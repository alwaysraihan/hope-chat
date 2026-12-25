/** Turns the messages shown in an open thread into search index rows. Pure. */
import { visibleText } from '../location/geo';
import type { ExtendedMessage } from '../../components/types/chat';
import { isDecryptPlaceholder } from '../e2ee/decryptState';
import { detectKind, type IndexedMessage } from '../v2/interactiveCore';

export function threadIndexRows(messages: ExtendedMessage[]): { rows: IndexedMessage[]; removed: string[] } {
  const rows: IndexedMessage[] = [];
  const removed: string[] = [];
  for (const raw of messages) {
    const m = raw as any;
    // Unconfirmed bubbles still carry a temporary id.
    if (m.threadIntro || m.system || m.pending || m.failed) continue;
    const id = String(m._id);
    if (m.deleted) {
      removed.push(id);
      continue;
    }
    if (m.messageKind === 'system' || m.messageKind === 'call_log') continue;
    const base = { id, sender: String(m.user?.name ?? ''), at: new Date(m.createdAt).getTime() || 0 };
    const type = m.media?.type;
    if (m.kind === 'file') {
      const name = String(m.kindMeta?.name ?? m.kindMeta?.fileName ?? m.kindMeta?.filename ?? 'File');
      rows.push({ ...base, text: name, kind: 'file' });
    } else if (m.kind) {
      continue;
    } else if (type === 'image' || type === 'video' || type === 'voice') {
      rows.push({ ...base, text: '', kind: type === 'voice' ? 'voice' : 'photo', ...(type === 'video' ? { media: 'video' as const } : {}) });
    } else if (typeof m.text === 'string' && m.text.trim() && !isDecryptPlaceholder(m.text)) {
      rows.push({ ...base, text: visibleText(m.text), kind: detectKind(visibleText(m.text)) });
    }
  }
  return { rows, removed };
}
