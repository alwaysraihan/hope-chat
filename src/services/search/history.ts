/**
 * Reading a chat's older history from the server and decrypting it here, for "Search in chat"
 * and the photos / files / links tabs. Mirrors how the thread decrypts (InboxContext); text
 * that cannot be opened yet is left out rather than shown.
 */
import { visibleText } from '../visibleText';
import { fetchHopenityChatMessages } from '../chatService';
import { mapApiMessageToTimeline } from '../chatMessagePreview';
import { chatFileFromMessage } from '../v2/chatFiles';
import { detectKind, type IndexedMessage } from '../v2/interactiveCore';
import { isDecryptPlaceholder } from '../e2ee/decryptState';
import { deriveConversationMessageKey, maybeDecryptContent } from '../e2ee/conversationCrypto';
import { maybeDecryptGroupContent } from '../e2ee/groupConversationCrypto';
import { buildGroupKeyring } from '../e2ee/groupKeyring';
import { readCachedGroupMembers } from '../e2ee/groupMemberCache';
import { decryptIncoming, isV2Envelope } from '../e2ee/secureMessaging';
import { cachedPeerDeviceId } from '../e2ee/peerSession';
import { isSenderKeyEnvelope, senderKeyCacheId } from '../e2ee/senderKey';
import { syncSenderKeysOnMiss } from '../e2ee/groupSenderKeys';
import { readPlaintext } from '../e2ee/sessionStore';
import { extractMessageSenderId } from '../../utils/extractMessageSender';
import { reconcileIndex, upsertIndex } from './searchIndexStore';

export type HistoryContext = {
  chatId: string;
  token: string;
  /** Which endpoint the thread uses (groups and v2 DMs). */
  useV2: boolean;
  isGroup: boolean;
  me: string;
  peerUserId?: string | null;
  /** userId -> display name, for rows that arrive without a sender. */
  names?: Record<string, string>;
  myName?: string;
};

export type HistoryItem = {
  id: string;
  at: number;
  sender: string;
  text: string;
  kind: IndexedMessage['kind'];
  media?: { type: 'image' | 'video' | 'voice'; url: string; thumbnail?: string };
  file?: { name: string; url: string; size?: number; mime?: string };
};

export type ChatKeys = { dm: Uint8Array | null; group: Uint8Array | null };

export function chatKeys(ctx: HistoryContext): ChatKeys {
  const keys: ChatKeys = { dm: null, group: null };
  try {
    if (ctx.isGroup) keys.group = buildGroupKeyring(ctx.chatId, readCachedGroupMembers(ctx.chatId));
    else if (ctx.peerUserId && ctx.me && ctx.me !== 'me') keys.dm = deriveConversationMessageKey(ctx.me, ctx.peerUserId, ctx.chatId);
  } catch {
    /* no key yet: encrypted rows are skipped */
  }
  return keys;
}

/** Plaintext of one field, or null when this phone cannot read it. */
function open(value: string, cacheSuffix: string, raw: Record<string, unknown>, ctx: HistoryContext, keys: ChatKeys): string | null {
  const id = String(raw.id);
  const senderId = String(extractMessageSenderId(raw) || raw.senderId || raw.senderUserId || '');
  if (isV2Envelope(value) || isSenderKeyEnvelope(value)) {
    const base = `${id}${cacheSuffix}`;
    const cacheId =
      isSenderKeyEnvelope(value) && !cacheSuffix ? senderKeyCacheId(id, value, Boolean(raw.editedAt ?? raw.edited_at)) : base;
    const out = decryptIncoming(cacheId, ctx.chatId, cachedPeerDeviceId(ctx.peerUserId ?? '') ?? '', value, keys, {
      senderUserId: senderId,
    });
    if (isSenderKeyEnvelope(value) && readPlaintext(cacheId, ctx.chatId) == null) {
      syncSenderKeysOnMiss(ctx.token);
      return null;
    }
    return isDecryptPlaceholder(out) ? null : out;
  }
  if (value.startsWith('HCG1:')) {
    const out = keys.group ? maybeDecryptGroupContent(value, keys.group) : value;
    return out === value ? null : out;
  }
  if (value.startsWith('HC1:')) {
    const out = keys.dm ? maybeDecryptContent(value, keys.dm) : value;
    return out === value ? null : out;
  }
  return value;
}

export const isDeletedRow = (raw: Record<string, unknown>) => Boolean(raw.deleted === true || raw.deletedAt || raw.deleted_at);

/** A raw API row as something searchable, or null (deleted, system, call, unreadable). */
export function decodeHistoryRow(raw: Record<string, unknown>, ctx: HistoryContext, keys: ChatKeys): HistoryItem | null {
  if (raw.id == null || isDeletedRow(raw)) return null;
  const at = new Date(String(raw.createdAt ?? raw.created_at)).getTime() || 0;
  const senderRaw = raw.sender as { name?: string } | undefined;
  const page = (raw.senderPage ?? raw.sender_page) as { name?: string } | undefined;
  const senderId = String(extractMessageSenderId(raw) || raw.senderId || raw.senderUserId || '');
  const sender =
    senderId && senderId === ctx.me ? ctx.myName ?? '' : page?.name ?? senderRaw?.name ?? ctx.names?.[senderId] ?? '';
  const base = { id: String(raw.id), at, sender };

  const file = chatFileFromMessage(raw);
  if (file) {
    return { ...base, text: file.name, kind: 'file', file: { name: file.name, url: file.url, size: file.size, mime: file.mime } };
  }

  const content = open(String(raw.content ?? raw.text ?? ''), '', raw, ctx, keys);
  if (content == null) return null;
  const parsed = mapApiMessageToTimeline({ ...raw, content });
  if (parsed.kind === 'file' && parsed.kindMeta?.wire) {
    const m = parsed.kindMeta as { url: string; name: string; size?: number; mime?: string };
    return { ...base, text: m.name, kind: 'file', file: { name: m.name, url: m.url, size: m.size, mime: m.mime } };
  }
  if (parsed.messageKind === 'system' || parsed.messageKind === 'call_log' || parsed.kind) return null;

  const media = parsed.media;
  if (media && (media.type === 'image' || media.type === 'video' || media.type === 'voice')) {
    const wire = media.remoteUri ?? media.url ?? '';
    const url = wire ? open(wire, ':remote', raw, ctx, keys) : null;
    if (!url || !/^https?:\/\//i.test(url)) return null;
    return {
      ...base,
      text: '',
      kind: media.type === 'voice' ? 'voice' : 'photo',
      media: { type: media.type, url, thumbnail: media.thumbnail },
    };
  }
  const text = visibleText(parsed.text ?? '');
  if (!text?.trim() || isDecryptPlaceholder(text)) return null;
  return { ...base, text, kind: detectKind(text) };
}

export function toIndexed(item: HistoryItem): IndexedMessage {
  const { id, at, sender, text, kind, media } = item;
  return { id, at, sender, text, kind, ...(media?.type === 'video' ? { media: 'video' as const } : {}) };
}

const PAGE_LIMIT = 50;

export type HistoryPage = { items: HistoryItem[]; nextBefore: number | string | null; scanned: number };

/**
 * One page of history, newest first, also keeping the search index in step with it.
 * Throws when the server cannot be reached or refuses, so a failure never looks like "nothing there".
 */
export async function fetchHistoryPage(ctx: HistoryContext, before?: number | string): Promise<HistoryPage> {
  const res = await fetchHopenityChatMessages(ctx.chatId, ctx.token, {
    limit: PAGE_LIMIT,
    before,
    isGroup: ctx.useV2,
    throwOnError: true,
  });
  const rows = res.messages as unknown as Record<string, unknown>[];
  const keys = chatKeys(ctx);
  // Oldest first: the order a ratchet expects.
  const ordered = [...rows].sort((a, b) => Number(a.id) - Number(b.id));
  const items: HistoryItem[] = [];
  for (const row of ordered) {
    try {
      const item = decodeHistoryRow(row, ctx, keys);
      if (item) items.push(item);
    } catch {
      /* one bad row must not hide the rest */
    }
  }
  items.reverse();

  const oldest = ordered.length ? Number(ordered[0]!.id) : NaN;
  const next = res.pagination?.nextBefore ?? (Number.isFinite(oldest) ? oldest : null);
  const more = res.pagination?.hasMore ?? rows.length >= PAGE_LIMIT;
  // `next === before` would fetch the same page forever.
  const nextBefore = more && next != null && String(next) !== String(before) ? next : null;

  upsertIndex(ctx.chatId, items.map(toIndexed), rows.filter(isDeletedRow).map(r => String(r.id)));
  reconcileIndex(ctx.chatId, rows.map(r => String(r.id)), { newest: before == null, oldest: nextBefore == null });
  return { items, nextBefore, scanned: rows.length };
}
