/* Pure: no storage or network. Safe to import from mappers and tests. */
/** The poll's question and option text travel ONLY inside the encrypted message
 *  content; the server stores option positions and counts. Wire plaintext: */
export function encodePollText(d: { question: string; options: string[] }): string {
  return JSON.stringify({ hcPoll: 1, q: d.question, o: d.options });
}
export function decodePollText(s: string): { question: string; options: string[] } | null {
  if (!s || s[0] !== '{') return null;
  try {
    const j = JSON.parse(s);
    if (j?.hcPoll !== 1 || typeof j.q !== 'string' || !Array.isArray(j.o)) return null;
    return { question: j.q, options: j.o.map((x: unknown) => String(x ?? '')) };
  } catch {
    return null;
  }
}
