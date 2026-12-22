/**
 * Pure text matching for every search box. Messages are end-to-end encrypted, so this runs on
 * the phone. Handles mixed case, Bangla (canonically equal spellings, zero-width joiners,
 * Bangla vs ASCII digits) and several words in any order.
 */

const INVISIBLE = /[\u00ad\u200b-\u200f\u2060\u2063\ufeff\ufe0e\ufe0f]/g;
/** Marks that belong to the character before them (Latin accents and the Bangla vowel signs). */
const COMBINING = /[\u0300-\u036f\u0981-\u0983\u09bc\u09be-\u09c4\u09c7\u09c8\u09cb-\u09cd\u09d7\u09e2\u09e3\u200b-\u200d\ufe0e\ufe0f]/;

/** One cluster in search form. */
function fold(s: string): string {
  return s
    .normalize('NFC')
    .replace(INVISIBLE, '')
    .toLowerCase()
    .replace(/[\u09e6-\u09ef]/g, d => String(d.charCodeAt(0) - 0x09e6));
}

export function normalizeSearch(text: string): string {
  return fold(text ?? '').replace(/\s+/g, ' ').trim();
}

export function searchTokens(query: string): string[] {
  return [...new Set(normalizeSearch(query).split(' ').filter(Boolean))];
}

/** True when every word of the query is in the (already normalized) text. An empty query matches nothing. */
export function matchesNormalized(normalizedText: string, tokens: string[]): boolean {
  return tokens.length > 0 && tokens.every(t => normalizedText.includes(t));
}

export function matchesQuery(text: string, query: string): boolean {
  return matchesNormalized(normalizeSearch(text), searchTokens(query));
}

/**
 * How well a name matches: 0 exact, 1 starts with it, 2 every word starts a word,
 * 3 contains it all. null = no match.
 */
export function nameRank(name: string, query: string): number | null {
  const n = normalizeSearch(name);
  const q = normalizeSearch(query);
  const tokens = searchTokens(query);
  if (!matchesNormalized(n, tokens)) return null;
  if (n === q) return 0;
  if (n.startsWith(q)) return 1;
  const words = n.split(' ');
  return tokens.every(t => words.some(w => w.startsWith(t))) ? 2 : 3;
}

/** Matching names only, best first; ties keep the given order (most recent chat first). */
export function rankByName<T>(items: T[], query: string, nameOf: (item: T) => string): T[] {
  return items
    .map((item, i) => ({ item, i, rank: nameRank(nameOf(item), query) }))
    .filter((r): r is { item: T; i: number; rank: number } => r.rank != null)
    .sort((a, b) => a.rank - b.rank || a.i - b.i)
    .map(r => r.item);
}

/** Start/end offsets in the ORIGINAL text of every matched word, merged and in order. */
export function findRanges(text: string, query: string): [number, number][] {
  const tokens = searchTokens(query);
  if (!tokens.length || !text) return [];
  // Normalize cluster by cluster, remembering where each output character came from.
  let norm = '';
  const from: number[] = [];
  const to: number[] = [];
  let i = 0;
  while (i < text.length) {
    let j = i + (text.codePointAt(i)! > 0xffff ? 2 : 1);
    while (j < text.length && COMBINING.test(text[j]!)) j++;
    const piece = fold(text.slice(i, j)).replace(/\s/g, ' ');
    for (let k = 0; k < piece.length; k++) {
      from.push(i);
      to.push(j);
    }
    norm += piece;
    i = j;
  }
  const hits: [number, number][] = [];
  for (const t of tokens) {
    for (let at = norm.indexOf(t); at >= 0; at = norm.indexOf(t, at + t.length)) {
      hits.push([from[at]!, to[at + t.length - 1]!]);
    }
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const merged: [number, number][] = [];
  for (const [s, e] of hits) {
    const last = merged[merged.length - 1];
    if (last && s <= last[1]) last[1] = Math.max(last[1], e);
    else merged.push([s, e]);
  }
  return merged;
}

/** A short piece of a long message around its first match, so the match is visible in two lines. */
export function snippet(text: string, query: string, before = 30): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  const first = findRanges(flat, query)[0];
  if (!first || first[0] <= before) return flat;
  let start = first[0] - before;
  const space = flat.indexOf(' ', start);
  if (space >= 0 && space < first[0]) start = space + 1;
  // Never begin inside a surrogate pair or on a vowel sign.
  while (start < first[0] && (COMBINING.test(flat[start]!) || (flat.charCodeAt(start) & 0xfc00) === 0xdc00)) start++;
  return `…${flat.slice(start)}`;
}

const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"'`]+/gi;

/** Web addresses inside a message, without the punctuation that follows them. */
export function extractLinks(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.match(URL_RE) ?? []) {
    let url = raw.replace(/[.,;:!?'"\]}>।]+$/, '');
    // A closing bracket belongs to the address only when it opened inside it.
    while (url.endsWith(')') && url.split('(').length < url.split(')').length) url = url.slice(0, -1);
    if (/^www\./i.test(url)) url = `https://${url}`;
    if (url.length > 10 && !out.includes(url)) out.push(url);
  }
  return out;
}

export function linkHost(url: string): string {
  return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').split(/[/?#]/)[0] ?? url;
}
