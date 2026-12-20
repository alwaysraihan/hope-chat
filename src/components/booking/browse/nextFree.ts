/** Turns the adapter's label ("Free now", "See open times") into the prototype's "Next free: …" line. */
export function nextFreeLine(label: string): string {
  const m = /^Free (.+)$/.exec(label);
  if (!m) return label;
  const w = m[1];
  return `Next free: ${w.charAt(0).toUpperCase()}${w.slice(1)}`;
}
