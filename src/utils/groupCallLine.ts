/**
 * The server writes group-call events into the chat as plain text from the
 * person concerned ("Raihan Sarkar started a audio call", "… joined the call",
 * "… left the call", "Call ended"). Read in a group, they are call events, not
 * something anyone typed: the app shows a call card or a small centered line.
 */
export type GroupCallLine =
  | { kind: 'started'; name: string; video: boolean }
  | { kind: 'joined' | 'left'; name: string }
  | { kind: 'ended' };

const STARTED = /^(.+) started an? (audio|video|voice) call$/i;
const JOINED = /^(.+) joined the call$/i;
const LEFT = /^(.+) left the call$/i;
const ENDED = /^call ended$/i;

export function parseGroupCallLine(text: unknown): GroupCallLine | null {
  if (typeof text !== 'string') return null;
  const t = text.trim();
  if (!t || t.length > 200) return null;
  let m = STARTED.exec(t);
  if (m) return { kind: 'started', name: m[1]!.trim(), video: m[2]!.toLowerCase() === 'video' };
  m = JOINED.exec(t);
  if (m) return { kind: 'joined', name: m[1]!.trim() };
  m = LEFT.exec(t);
  if (m) return { kind: 'left', name: m[1]!.trim() };
  return ENDED.test(t) ? { kind: 'ended' } : null;
}

/** The centered line for joined / left / ended; `own` when it is about the reader. */
export function groupCallSystemText(line: GroupCallLine, own: boolean, lang: 'en' | 'bn' = 'en'): string {
  if (line.kind === 'ended') return lang === 'bn' ? 'কল শেষ হয়েছে' : 'Call ended';
  if (line.kind === 'joined') {
    if (lang === 'bn') return own ? 'আপনি কলে যোগ দিয়েছেন' : `${line.name} কলে যোগ দিয়েছেন`;
    return own ? 'You joined the call' : `${line.name} joined the call`;
  }
  if (line.kind === 'left') {
    if (lang === 'bn') return own ? 'আপনি কল ছেড়েছেন' : `${line.name} কল ছেড়েছেন`;
    return own ? 'You left the call' : `${line.name} left the call`;
  }
  const video = line.kind === 'started' && line.video;
  const what = video ? 'video call' : 'voice call';
  if (lang === 'bn') return `${own ? 'আপনি' : line.name} ${video ? 'ভিডিও' : 'ভয়েস'} কল শুরু করেছেন`;
  return own ? `You started a ${what}` : `${line.name} started a ${what}`;
}
