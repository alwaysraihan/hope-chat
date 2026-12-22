/** What "Try again" does for a failed bubble. Pure, so it is unit-testable. */
import type { ExtendedMessage } from '../components/types/chat';

export type RetryPlan =
  | { kind: 'text' }
  | { kind: 'media'; type: 'image' | 'video'; uri: string }
  | { kind: 'voice'; uri: string }
  | { kind: 'document'; uri: string; name: string; size: number; mime: string }
  /** A media bubble with no local copy to upload: nothing may be sent. */
  | { kind: 'missing' };

export function retryPlan(msg: Pick<ExtendedMessage, 'text' | 'media' | 'kind' | 'kindMeta'>): RetryPlan {
  if (msg.kind === 'file') {
    // Its text is only a label: it must never be sent as a text message.
    const { localUri, name, size, mime } = (msg.kindMeta ?? {}) as Record<string, unknown>;
    return typeof localUri === 'string' && localUri
      ? { kind: 'document', uri: localUri, name: String(name), size: Number(size), mime: String(mime) }
      : { kind: 'missing' };
  }
  const type = msg.media?.type;
  if (type === 'image' || type === 'video' || type === 'voice') {
    const uri = msg.media?.localUri;
    if (uri) return type === 'voice' ? { kind: 'voice', uri } : { kind: 'media', type, uri };
    // Never fall through to a text send with no text.
    if (!msg.text) return { kind: 'missing' };
  }
  return { kind: 'text' };
}

type FileProbe = {
  exists: (path: string) => Promise<boolean>;
  stat: (path: string) => Promise<unknown>;
};

export async function localFileExists(uri: string, fs: FileProbe): Promise<boolean> {
  try {
    // content:// and friends are not paths; only stat can resolve them.
    if (/^(?!file:)[a-z][a-z0-9+.-]*:/i.test(uri)) return !!(await fs.stat(uri));
    let path = uri.replace(/^file:\/\//, '');
    if (uri.startsWith('file:')) path = decodeURIComponent(path);
    return await fs.exists(path);
  } catch {
    return false;
  }
}

/** The caption of one picked batch. `messageId` is set once its text message exists, so it is only created once. */
export type HeldCaption = { text: string; messageId?: string };

export function captionStep(
  held: HeldCaption,
  messages: ReadonlyArray<Pick<ExtendedMessage, '_id' | 'failed'>>,
): 'send' | 'retry' | 'none' {
  if (!held.messageId) return 'send';
  // Sent, sending, or deleted by the user: leave it alone.
  return messages.some(m => String(m._id) === held.messageId && m.failed) ? 'retry' : 'none';
}
