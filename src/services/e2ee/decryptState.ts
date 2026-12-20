/**
 * What a message shows when it cannot be decrypted, and when that is final.
 *
 * A message is never left on "Decrypting…" forever. It shows the transient
 * placeholder only while a fix can still arrive on its own (the group key is
 * loading, a sender key is being fetched). After `DECRYPT_GRACE_MS`, or once
 * the fetch that could fix it has finished, it is finalized to text that says
 * why and what the user can do — the way WhatsApp shows "Waiting for this
 * message". The real ciphertext stays on the message (`pendingCipherText`), so
 * a key that arrives later still swaps the real text in.
 *
 * These are English strings in message state; `localizeDecryptPlaceholder`
 * maps them to Bangla at render time.
 */

export const DECRYPTING_TEXT = '🔒 Decrypting…';
/** A sender key (HCG2) never reached this device. Resolves when the sender is online. */
export const WAITING_FOR_KEY_TEXT = '🔒 Waiting for this message. Ask the sender to open HopeChat.';
/** No key on this device opens it (wrong key, broken session, corrupted). */
export const CANNOT_DECRYPT_TEXT = "🔒 Can't decrypt this message. Ask the sender to send it again.";
/** HC2 message sealed only for the sender's other devices, before this install existed. */
export const NOT_FOR_DEVICE_TEXT = '🔒 Sent before you signed in on this device.';

/** A quoted (reply) snippet that cannot be read here. Short and static. */
export const QUOTE_UNREADABLE_TEXT = '🔒 Message';

/** How long a message may stay on "Decrypting…" before it is finalized. */
export const DECRYPT_GRACE_MS = 10_000;

const ALL = new Set([QUOTE_UNREADABLE_TEXT, DECRYPTING_TEXT, WAITING_FOR_KEY_TEXT, CANNOT_DECRYPT_TEXT, NOT_FOR_DEVICE_TEXT]);

export function isDecryptPlaceholder(text: unknown): boolean {
  return typeof text === 'string' && ALL.has(text);
}

/** The final text for a message whose ciphertext still does not open. */
export function finalUndecryptableText(cipher: string | undefined | null): string {
  if (cipher && cipher.startsWith('HCG2:')) return WAITING_FOR_KEY_TEXT;
  return CANNOT_DECRYPT_TEXT;
}

type Pendingish = {
  _id?: string | number;
  text?: string;
  pendingCipherText?: string;
};

/** Ids already finalized this session, so a re-map does not restart the wait. */
const finalized = new Set<string>();

/** For tests. */
export function __resetFinalized(): void {
  finalized.clear();
}

/**
 * The text a freshly mapped message should show: the final text if this id
 * was already finalized, otherwise what the mapper produced.
 */
export function settledPlaceholder<T extends string | undefined>(
  id: string,
  text: T,
  cipher: string | undefined,
): T | string {
  if (text === DECRYPTING_TEXT && finalized.has(id)) return finalUndecryptableText(cipher);
  return text;
}

/**
 * Replace every still-transient placeholder with its final text. Returns the
 * same array when nothing changed, so a React state setter does not re-render.
 */
export function finalizePendingDecrypts<T extends Pendingish>(list: T[]): T[] {
  let changed = false;
  const out = list.map(m => {
    if (m.text !== DECRYPTING_TEXT) return m;
    changed = true;
    if (m._id != null) {
      if (finalized.size > 5000) finalized.clear();
      finalized.add(String(m._id));
    }
    return { ...m, text: finalUndecryptableText(m.pendingCipherText) };
  });
  return changed ? out : list;
}

export function countTransientDecrypts(list: Pendingish[]): number {
  let n = 0;
  for (const m of list) if (m.text === DECRYPTING_TEXT) n++;
  return n;
}

const BN: Record<string, string> = {
  [DECRYPTING_TEXT]: '🔒 ডিক্রিপ্ট হচ্ছে…',
  [WAITING_FOR_KEY_TEXT]: '🔒 এই মেসেজের অপেক্ষায়। প্রেরককে HopeChat খুলতে বলুন।',
  [CANNOT_DECRYPT_TEXT]: '🔒 এই মেসেজটি ডিক্রিপ্ট করা যাচ্ছে না। প্রেরককে আবার পাঠাতে বলুন।',
  [QUOTE_UNREADABLE_TEXT]: '🔒 মেসেজ',
  [NOT_FOR_DEVICE_TEXT]: '🔒 এই ডিভাইসে সাইন ইন করার আগে পাঠানো হয়েছে।',
};

export function localizeDecryptPlaceholder(text: string, lang: string): string {
  if (lang !== 'bn') return text;
  return BN[text] ?? text;
}
