/** A location request bubble asks the composer of the same chat to open the share screen. */
type Listener = (chatId: string) => void;
const listeners = new Set<Listener>();

export function onAnswerRequest(f: Listener): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
export function answerLocationRequest(chatId: string): void {
  listeners.forEach(f => f(chatId));
}
