/** What was typed in the login box, as the server wants it: exactly one of these. */
export type LoginId = { email?: string; phoneNumber?: string; username?: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The rule for choosing a username. An "@" in front is allowed when logging in. */
const USERNAME = /^@?[a-zA-Z0-9_.]{3,30}$/;

/** A Bangladeshi mobile number however it was typed (also with Bangla digits), as +8801XXXXXXXXX. */
function bdPhone(typed: string): string | null {
  // Letters mean it is a username, even when enough digits are in it ("rahim01712345678").
  if (!/^[+\d\s().-]+$/.test(typed)) return null;
  const m = typed.replace(/\D/g, '').replace(/^00/, '').match(/^(?:880|0)?(1[3-9]\d{8})$/);
  return m ? `+880${m[1]}` : null;
}

/** What the person seems to be typing, right or not: decides which hint helps. */
export function loginIdKind(typed: string): 'email' | 'phone' | 'username' {
  const s = typed.trim();
  if (s.lastIndexOf('@') > 0) return 'email';
  return /^[+\d০-৯\s().-]+$/.test(s) ? 'phone' : 'username';
}

export function readLoginId(typed: string): LoginId | null {
  const s = typed.trim().replace(/[০-৯]/g, d => String(d.charCodeAt(0) - 0x09e6));
  if (EMAIL.test(s)) return { email: s };
  const phoneNumber = bdPhone(s);
  if (phoneNumber) return { phoneNumber };
  return USERNAME.test(s) ? { username: s.replace(/^@/, '') } : null;
}
