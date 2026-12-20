import type { ApiLastMessageLike } from './chatMessagePreview';

/**
 * Last readable preview per chat. A reaction (or any envelope this device
 * cannot open) must not replace a good preview with a lock line.
 */
const lastGoodPreview = new Map<string, { messageId: string; preview: string }>();

/** True when the row says it is a reaction, or says nothing about its type. */
function mayBeReaction(last: ApiLastMessageLike): boolean {
  const t = `${last.messageType ?? ''} ${last.type ?? ''} ${last.kind ?? ''} ${String((last.meta ?? last.metadata ?? {}).kind ?? '')}`
    .trim()
    .toLowerCase();
  return t === '' || t.includes('reaction');
}

/**
 * Settle the subtitle for a row. Readable previews are remembered. An
 * unreadable group preview falls back to the remembered one when the row is a
 * reaction (or untyped, or the very same message); otherwise it stays a lock.
 */
export function settleGroupPreview(
  chatId: string,
  messageId: string,
  last: ApiLastMessageLike,
  preview: string,
  unreadable: boolean,
  isGroup: boolean,
  fallbackPreview?: string,
): string {
  if (!isGroup || !chatId) return preview;
  const good = lastGoodPreview.get(chatId);
  if (!unreadable) {
    if (preview) lastGoodPreview.set(chatId, { messageId, preview });
    return preview;
  }
  if (good && (good.messageId === messageId || mayBeReaction(last))) return good.preview;
  if (fallbackPreview && fallbackPreview !== 'Sent a message' && !/^(\S+: )?🔒/.test(fallbackPreview) && mayBeReaction(last)) {
    return fallbackPreview;
  }
  return preview;
}


/** For tests. */
export function __resetGoodPreviews(): void {
  lastGoodPreview.clear();
}
