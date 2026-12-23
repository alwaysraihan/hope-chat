/**
 * The last messages a reporter can see, attached to a report with their consent.
 * Messages are end-to-end encrypted, so the server cannot read them: only this
 * phone can supply them, already decrypted.
 */
import type { ExtendedMessage } from '../components/types/chat';
import { isDecryptPlaceholder } from './e2ee/decryptState';
import { isExpired, type ChatTimer } from './disappearing';

export const REPORT_MESSAGE_LIMIT = 20;
export const REPORT_TEXT_LIMIT = 2000;

export type ReportedMessage = {
  senderId: string;
  senderName: string;
  sentAt: string;
  text?: string;
  media?: { type: string; url?: string };
};

const isWebUrl = (v: unknown): v is string =>
  typeof v === 'string' && v.length <= 2048 && /^https?:\/\//i.test(v);

function toReported(m: ExtendedMessage, fallbackName: string): ReportedMessage | null {
  const senderId = String(m.user?._id ?? '');
  const sent = new Date(m.createdAt as Date | string | number);
  if (!senderId || senderId === 'system' || Number.isNaN(sent.getTime())) return null;
  if (m.system || m.threadIntro || m.deleted || m.pending || m.failed) return null;
  if (m.messageKind === 'system' || m.messageKind === 'call_log') return null;

  const text = typeof m.text === 'string' && !isDecryptPlaceholder(m.text) ? m.text.trim() : '';
  const type = m.media?.type ?? (m.kind && m.kind !== 'text' ? m.kind : undefined);
  const url = [m.media?.remoteUri, m.media?.url, m.kindMeta?.url].find(isWebUrl);
  if (!text && !type) return null;

  const name = typeof m.user?.name === 'string' ? m.user.name.trim() : '';
  return {
    senderId: senderId.slice(0, 100),
    senderName: (name && name !== 'Unknown' ? name : fallbackName).slice(0, 120),
    sentAt: sent.toISOString(),
    ...(text ? { text: text.slice(0, REPORT_TEXT_LIMIT) } : {}),
    ...(type ? { media: { type: type.slice(0, 40), ...(url ? { url } : {}) } } : {}),
  };
}

/** Oldest to newest, at most the last 20. Accepts the thread in either order. */
export function buildReportMessages(
  messages: readonly ExtendedMessage[],
  opts: { fallbackName?: string; timer?: ChatTimer | null } = {},
): ReportedMessage[] {
  const out: ReportedMessage[] = [];
  for (const m of messages) {
    const row = toReported(m, opts.fallbackName ?? 'Unknown');
    // A disappeared message is no longer visible to the reporter, so it is not sent.
    if (row && !isExpired(Date.parse(row.sentAt), opts.timer ?? null)) out.push(row);
  }
  out.sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  return out.slice(-REPORT_MESSAGE_LIMIT);
}
