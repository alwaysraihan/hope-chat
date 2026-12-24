/** Checks and formats for the backup password and the backup code. Pure: nothing here leaves the phone. */

export const PASSWORD_MIN = 8;
export const CODE_DIGITS = 48;

export type Strength = 'short' | 'weak' | 'good' | 'strong';

const COMMON = /pass?w[o0]rd|qwert|asdf|iloveyou|letmein|welcome|hopenity|hopechat|bangladesh|123456|654321|abcdef/i;

/** "weak" is refused: someone who got hold of the locked copy could try those first. */
export function passwordStrength(password: string): Strength {
  const p = password.normalize('NFKC');
  const chars = [...p];
  if (chars.length < PASSWORD_MIN) return 'short';
  const different = new Set(chars.map(x => x.toLowerCase())).size;
  const onlyDigits = /^\d+$/.test(p);
  // What is left without the well-known part has to carry the password.
  const rest = p.replace(new RegExp(COMMON.source, 'gi'), '');
  if (different < 5 || (onlyDigits && chars.length < 10) || (COMMON.test(p) && [...rest].length < 6)) return 'weak';
  const kinds = [/\p{Ll}|\p{Lo}/u, /\p{Lu}/u, /\d/, /[^\p{L}\p{M}\d]/u].filter(r => r.test(p)).length;
  if (chars.length >= 14 || (chars.length >= 10 && kinds >= 3)) return 'strong';
  return 'good';
}

export const canUsePassword = (password: string): boolean => {
  const s = passwordStrength(password);
  return s === 'good' || s === 'strong';
};

/** Only the digits, in Latin or Bangla numerals, however they were typed or pasted. */
export function codeDigits(text: string): string {
  return text
    .replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6))
    .replace(/\D/g, '')
    .slice(0, CODE_DIGITS);
}

export const codeGroups = (code: string): string[] => codeDigits(code).match(/.{1,4}/g) ?? [];

/** How the box shows it while typing: four groups on a line, so three full lines is the whole code. */
export const codeLines = (code: string): string =>
  codeGroups(code).reduce((out, g, i) => out + (i === 0 ? '' : i % 4 === 0 ? '\n' : ' ') + g, '');
