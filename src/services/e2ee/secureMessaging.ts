/**
 * The one entry point the app uses for encrypted messaging.
 *
 * Everything below the surface — X3DH, the Double Ratchet, session persistence,
 * the plaintext cache — is hidden behind two calls: `encryptOutgoing` and
 * `decryptIncoming`.
 *
 * WIRE FORMAT
 *   HC2:<base64(json)>   where json = { h: ratchetHeader, x?: x3dhHeader, b: body }
 *
 * `x` is present only on the first message of a session, carrying what the peer
 * needs to derive the same secret.
 *
 * MIGRATION — READ THIS
 * ---------------------
 * Three formats now coexist and all must keep working:
 *
 *   HC2:   this scheme — real E2EE, the server cannot read it
 *   HC1:   the OLD scheme, whose key derived from user ids the server knows.
 *          It is NOT secure, but millions of existing messages use it, so it
 *          stays READ-ONLY: we decrypt it, we never produce it again.
 *   plain  older still, no encryption
 *
 * Refusing to read HC1 would blank out every historical conversation, so
 * `decryptIncoming` falls back to it. New messages are always HC2 when a
 * session can be built.
 *
 * PERFORMANCE
 * `decryptIncoming` consults the plaintext cache FIRST and returns immediately
 * on a hit. Ratchet keys are ordered and single-use, so a message is decrypted
 * exactly once in its lifetime; every later render is a cache read. This is
 * what keeps a long conversation instant instead of O(n).
 */
import { catchUpHistory } from './archive';
import {
  initSender,
  initReceiver,
  ratchetDecrypt,
  ratchetEncrypt,
  type RatchetHeader,
  type RatchetState,
} from './doubleRatchet';
import { deviceId, getOrCreateSignedPreKey, unb64 } from './identity';
import { acceptSession, initiateSession, type InitialMessageHeader, type PeerBundle } from './x3dh';
import {
  cachePlaintext,
  claimPlaintext,
  isUnproven,
  noteBuiltOn,
  loadOldSession,
  loadSession,
  readPendingHeader,
  readPlaintext,
  readSessionOrigin,
  saveOldSession,
  saveSession,
  sessionForSending,
  writePendingHeader,
  writeSessionOrigin,
} from './sessionStore';
import {
  CANNOT_DECRYPT_TEXT,
  DECRYPTING_TEXT,
  NOT_FOR_DEVICE_TEXT,
} from './decryptState';
import { maybeDecryptContent } from './conversationCrypto';
import { maybeDecryptGroupContent } from './groupConversationCrypto';
import {
  decryptGroupMessage,
  encryptGroupWithSenderKey,
  isSenderKeyEnvelope,
  SENDER_KEY_SENDING_ENABLED,
} from './senderKey';

export const WIRE_V2 = 'HC2:';

/**
 * MASTER SWITCH for producing HC2 messages. READING is always on.
 *
 * ON, but only ever takes effect through `peerSession.resolvePeerKeys`, which
 * sends HC2 solely when EVERY device of the recipient advertises
 * `protocol >= 2` in its published bundle. Until the backend stores and returns
 * that field, no bundle qualifies and every message stays on the legacy path
 * (old clients are unaffected). Sender-key GROUP sending is a separate switch
 * (`SENDER_KEY_SENDING_ENABLED`) and stays off until key distribution ships.
 */
export const E2EE_V2_SENDING_ENABLED = true;

type Sealed = {
  h: RatchetHeader;
  x?: InitialMessageHeader;
  b: string;
};

/**
 * One message, sealed once per RECIPIENT DEVICE.
 *
 * A ratchet session is between two devices, so ciphertext sealed for someone's
 * phone cannot be opened by their tablet. `m` maps the recipient's deviceId to
 * their own copy; a reader looks up the entry for the device it is running on.
 *
 * The single-envelope shape is still accepted on read, so a message produced by
 * an earlier build stays readable.
 */
type Envelope = Sealed & {
  m?: Record<string, Sealed>;
  /**
   * The SENDER's device id. Lets the reader pick the right ratchet session
   * when the sender has several devices; optional, so envelopes from older
   * builds (without it) still read through the header or the cached device.
   */
  d?: string;
  /** The SENDER's signed prekey id: a different one later means they signed in again and lost this session. */
  s?: number;
};

/**
 * Messages that already failed, so a re-render or re-map does not redo the
 * X3DH and ratchet work for each of them. Cleared for a conversation whenever
 * one of its messages opens (the session moved, so an earlier failure may now
 * succeed). In memory only: a restart retries once.
 */
const failed = new Map<string, string>();
function rememberFailure(messageId: string, conversationId: string, text: string): string {
  catchUpHistory(); // another phone of this person may have read it
  if (messageId) {
    if (failed.size > 2000) failed.clear();
    failed.set(`${conversationId}\u0000${messageId}`, text);
  }
  return text;
}
function forgetFailures(conversationId: string): void {
  const prefix = `${conversationId}\u0000`;
  for (const k of failed.keys()) if (k.startsWith(prefix)) failed.delete(k);
}
/** For tests. */
export function __resetDecryptFailures(): void {
  failed.clear();
}

function openWithFreshSession(
  env: Sealed,
): { state: RatchetState; plaintext: string } | null {
  if (!env.x) return null;
  const secret = acceptSession(env.x);
  if (!secret) return null;
  const fresh = initReceiver(secret, unb64(getOrCreateSignedPreKey().priv));
  const out = ratchetDecrypt(fresh, env.h, env.b);
  return out;
}

function encode(env: Envelope): string {
  const json = JSON.stringify(env);
  let s = '';
  const bytes = new TextEncoder().encode(json);
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!);
  return WIRE_V2 + btoa(s);
}

function decode(wire: string): Envelope | null {
  try {
    const bin = atob(wire.slice(WIRE_V2.length));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes)) as Envelope;
  } catch {
    return null;
  }
}

export function isV2Envelope(content: string): boolean {
  return typeof content === 'string' && content.startsWith(WIRE_V2);
}

/**
 * Encrypt for a peer. Returns null when no session can be established — the
 * caller must then decide to send plaintext or refuse, rather than have this
 * silently downgrade.
 */
export function encryptOutgoing(
  conversationId: string,
  peer: PeerBundle,
  plaintext: string,
): string | null {
  // Gated — see E2EE_V2_SENDING_ENABLED. Returning null makes the caller use
  // the legacy path, which is what every existing client understands.
  if (!E2EE_V2_SENDING_ENABLED) return null;
  let state: RatchetState | null = sessionForSending(conversationId, peer);
  let x3dhHeader: InitialMessageHeader | undefined = state
    ? readPendingHeader<InitialMessageHeader>(conversationId, peer.deviceId) ?? undefined
    : undefined;

  if (!state) {
    const session = initiateSession(peer, deviceId());
    // A failed signature check means the bundle may be substituted. Abort.
    if (!session) return null;
    state = initSender(session.secret, unb64(peer.signedPreKey));
    x3dhHeader = session.header;
  }

  const out = ratchetEncrypt(state, plaintext);
  if (!out) return null;
  saveSession(conversationId, peer.deviceId, out.state);
  if (x3dhHeader) writePendingHeader(conversationId, peer.deviceId, x3dhHeader);
  return encode({ h: out.header, x: x3dhHeader, b: out.body, d: deviceId(), s: getOrCreateSignedPreKey().id });
}

/**
 * Decrypt an incoming body. Handles all three formats, and caches the result so
 * this cost is paid once per message ever.
 *
 * `legacyKeys` carries the old id-derived keys purely so historical messages
 * stay readable; they are never used to produce anything new.
 */
export function decryptIncoming(
  messageId: string,
  conversationId: string,
  peerDeviceId: string,
  content: string,
  legacyKeys?: { dm?: Uint8Array | null; group?: Uint8Array | null },
  opts?: { senderUserId?: string },
): string {
  if (!content) return content;

  // Fast path — already decrypted once.
  const chat = conversationId;
  const cached = messageId ? readPlaintext(messageId, chat) : null;
  // Saved by an earlier version, which did not note the chat. Message keys work once: if ours still opens this one, the
  // saved text is another chat's message with the same number; if not, it is ours.
  const unproven = cached != null && isUnproven(messageId, chat);
  if (cached != null && !unproven) return cached;
  const failure = (text: string): string => {
    if (cached == null) return rememberFailure(messageId, conversationId, text);
    claimPlaintext(messageId, chat);
    return cached;
  };

  // Groups use sender keys (HCG2): one ciphertext for the whole group.
  if (isSenderKeyEnvelope(content)) {
    const out = decryptGroupMessage(conversationId, content, opts?.senderUserId || undefined);
    if (out == null) {
      // The sender's key distribution has not arrived yet. This resolves on its
      // own once it does, so say "not yet" rather than "broken".
      return cached ?? DECRYPTING_TEXT;
    }
    if (messageId) cachePlaintext(messageId, out, { chat });
    return out;
  }

  if (isV2Envelope(content)) {
    const memo = messageId ? failed.get(`${conversationId}\u0000${messageId}`) : undefined;
    if (memo && cached == null) return memo;

    const parsed = decode(content);
    if (!parsed) return failure(CANNOT_DECRYPT_TEXT);

    // Multi-device: take the copy sealed for THIS device. Anything else was
    // sealed for a different ratchet session and will not open.
    const mine = parsed.m ? parsed.m[deviceId()] : undefined;
    if (parsed.m && !mine) {
      // Nothing addressed to this device — usually a message sent before this
      // install existed, which no key here can open.
      return failure(NOT_FOR_DEVICE_TEXT);
    }
    const env: Sealed = mine ?? parsed;
    // The session is per SENDER device: the X3DH header names it, newer
    // envelopes carry it, and older ones fall back to the cached peer device.
    const fromDevice = env.x?.deviceId || parsed.d || peerDeviceId;

    let result: { state: RatchetState; plaintext: string } | null = null;
    let keepOurSession = false;
    let fromFresh = false;
    const existing = fromDevice ? loadSession(conversationId, fromDevice) : null;
    if (existing) result = ratchetDecrypt(existing, env.h, env.b);
    if (!result && env.x && fromDevice) {
      // No session, or the stored one cannot open this: the sender started a
      // new session (reinstall, new device, lost state). Accept it — unless it
      // is the very header our current session was built from, which only a
      // replay of an old message would carry.
      const origin = readSessionOrigin(conversationId, fromDevice);
      if (!existing || origin !== env.x.ephemeralKey) {
        result = openWithFreshSession(env);
        fromFresh = !!result;
        // Both sides started a session at once (each sent before hearing from
        // the other). Both must settle on ONE: the session started by the
        // lower device id wins. If that is ours, read this message but keep
        // our session; the peer adopts ours when our message reaches it.
        keepOurSession =
          !!result &&
          !!existing &&
          readPendingHeader(conversationId, fromDevice) != null &&
          deviceId() < fromDevice;
      }
    }
    if (!result && fromDevice) {
      // Sent before that phone signed out and in again, and only arriving now.
      const old = loadOldSession(conversationId, fromDevice);
      result = old ? ratchetDecrypt(old, env.h, env.b) : null;
      if (result && result.plaintext !== cached) {
        saveOldSession(conversationId, fromDevice, result.state);
        keepOurSession = true;
      }
    }
    if (!result) return failure(CANNOT_DECRYPT_TEXT);
    // An old first message opened a second time gives the text we have: keep the sessions as they are.
    if (result.plaintext === cached) {
      claimPlaintext(messageId, chat);
      return cached;
    }

    if (!keepOurSession) {
      saveSession(conversationId, fromDevice, result.state);
      if (fromFresh && env.x) {
        writeSessionOrigin(conversationId, fromDevice, env.x.ephemeralKey);
        noteBuiltOn(conversationId, fromDevice, parsed.s);
      }
      // The peer answered on this session: it has our first message, so later
      // envelopes no longer need to repeat the X3DH header.
      writePendingHeader(conversationId, fromDevice, null);
    }
    forgetFailures(conversationId);
    if (messageId) {
      cachePlaintext(messageId, result.plaintext, { chat });
    }
    return result.plaintext;
  }

  // Legacy formats — read-only, kept so existing history is not lost.
  // A key that does not open it gives the final text, never the envelope.
  if (content.startsWith('HC1:') && legacyKeys?.dm) {
    const out = maybeDecryptContent(content, legacyKeys.dm);
    if (out === content) return CANNOT_DECRYPT_TEXT;
    if (messageId) cachePlaintext(messageId, out, { chat, backedUp: false });
    return out;
  }
  if (content.startsWith('HCG1:') && legacyKeys?.group) {
    const out = maybeDecryptGroupContent(content, legacyKeys.group);
    if (out === content) return CANNOT_DECRYPT_TEXT;
    if (messageId) cachePlaintext(messageId, out, { chat, backedUp: false });
    return out;
  }

  // An envelope we have no key for YET. Never show raw ciphertext.
  if (content.startsWith('HC1:') || content.startsWith('HCG1:')) {
    return DECRYPTING_TEXT;
  }

  return content;
}

/**
 * Encrypt for EVERY device a peer has published.
 *
 * A ratchet session is between two devices, so ciphertext sealed for a phone
 * cannot be opened by the same person's tablet. Each device therefore gets its
 * own envelope, and the caller sends the fan-out together.
 *
 * All-or-nothing: if ANY device cannot be sealed (bad signature, ratchet
 * failure) this returns null, because a device left out would show the message
 * as permanently unreadable. The caller then falls back (new conversation) or
 * refuses (already-encrypted conversation).
 */
export function encryptOutgoingMultiDevice(
  conversationId: string,
  bundles: PeerBundle[],
  plaintext: string,
  /** Our own other phones: left out when one cannot be sealed for. */
  own: PeerBundle[] = [],
): string | null {
  if (!E2EE_V2_SENDING_ENABLED) return null;

  const m: Record<string, Sealed> = {};
  for (const bundle of [...bundles, ...own]) {
    const optional = !bundles.includes(bundle);
    let state: RatchetState | null = sessionForSending(conversationId, bundle);
    // Until the peer answers, every envelope repeats the session's X3DH header.
    let x3dhHeader: InitialMessageHeader | undefined = state
      ? readPendingHeader<InitialMessageHeader>(conversationId, bundle.deviceId) ?? undefined
      : undefined;
    if (!state) {
      const session = initiateSession(bundle, deviceId());
      // Skip a device whose bundle fails signature verification rather than
      // abandoning the send — but if EVERY device fails we return null so the
      // caller falls back instead of sending something nobody can read.
      if (!session && optional) continue;
      if (!session) return null;
      state = initSender(session.secret, unb64(bundle.signedPreKey));
      x3dhHeader = session.header;
    }
    const out = ratchetEncrypt(state, plaintext);
    if (!out && optional) continue;
    if (!out) return null;
    saveSession(conversationId, bundle.deviceId, out.state);
    if (x3dhHeader) writePendingHeader(conversationId, bundle.deviceId, x3dhHeader);
    m[bundle.deviceId] = { h: out.header, x: x3dhHeader, b: out.body };
  }

  const devices = Object.keys(m);
  if (devices.length === 0) return null;

  // The top-level fields carry the first device's copy so a reader that does not
  // understand `m` still finds something valid rather than failing outright.
  const first = m[devices[0]!]!;
  return encode({ ...first, m, d: deviceId(), s: getOrCreateSignedPreKey().id });
}

/**
 * Seal for one device on a ONE-WAY session (we only ever send on it).
 *
 * Unlike `encryptOutgoing`, the X3DH header is attached to EVERY envelope, not
 * just the first: the peer never replies on this session, so we can never know
 * the first envelope arrived. A receiver that missed it starts the session from
 * any later one (the chain skips forward). The caller keeps the returned header
 * and passes it back on the next call.
 */
export function encryptOneWay(
  conversationId: string,
  peer: PeerBundle,
  plaintext: string,
  header?: InitialMessageHeader | null,
): { wire: string; header: InitialMessageHeader | undefined } | null {
  let state: RatchetState | null = sessionForSending(conversationId, peer);
  let x = header ?? undefined;
  if (!state) {
    const session = initiateSession(peer, deviceId());
    if (!session) return null;
    state = initSender(session.secret, unb64(peer.signedPreKey));
    x = session.header;
  }
  const out = ratchetEncrypt(state, plaintext);
  if (!out) return null;
  saveSession(conversationId, peer.deviceId, out.state);
  return { wire: encode({ h: out.header, x, b: out.body }), header: x };
}

/**
 * Open a pairwise HC2 envelope addressed to this device, for internal payloads
 * (group sender keys) rather than chat messages: no plaintext cache, no
 * placeholder text, null on any failure.
 *
 * Also returns the X3DH header when the envelope started a new session, so the
 * caller can check the sender's identity key against the directory.
 *
 * If a stored session cannot open the envelope but the envelope carries a fresh
 * X3DH header (the sender reinstalled or lost its state), a new session is
 * accepted in its place.
 */
export function decryptPairwise(
  conversationId: string,
  peerDeviceId: string,
  wire: string,
): { plaintext: string; x?: InitialMessageHeader } | null {
  if (!isV2Envelope(wire)) return null;
  const parsed = decode(wire);
  if (!parsed) return null;
  const mine = parsed.m ? parsed.m[deviceId()] : parsed;
  if (!mine) return null;

  const existing = loadSession(conversationId, peerDeviceId);
  if (existing) {
    const out = ratchetDecrypt(existing, mine.h, mine.b);
    if (out) {
      saveSession(conversationId, peerDeviceId, out.state);
      return { plaintext: out.plaintext };
    }
  }
  if (!mine.x || mine.x.deviceId !== peerDeviceId) return null;
  const secret = acceptSession(mine.x);
  if (!secret) return null;
  const fresh = initReceiver(secret, unb64(getOrCreateSignedPreKey().priv));
  const out = ratchetDecrypt(fresh, mine.h, mine.b);
  if (!out) return null;
  saveSession(conversationId, peerDeviceId, out.state);
  return { plaintext: out.plaintext, x: mine.x };
}

/**
 * Encrypt a GROUP message with this device's sender key (HCG2). One
 * ciphertext serves every member.
 *
 * Callers must have distributed the key first — use `sealGroupMessage` in
 * `groupSenderKeys.ts`, which does that and decides HCG2 vs HCG1.
 */
export function encryptGroupOutgoing(
  groupId: string,
  senderUserId: string,
  plaintext: string,
): string | null {
  if (!SENDER_KEY_SENDING_ENABLED) return null;
  return encryptGroupWithSenderKey(groupId, senderUserId, plaintext);
}

/** Remember our own outgoing plaintext so we can render what we just sent. */
/** Under the id this phone gave it; the caller saves it again under the server's id, and that one is backed up. */
export function rememberOwnMessage(messageId: string, plaintext: string): void {
  cachePlaintext(messageId, plaintext, { backedUp: false });
}
