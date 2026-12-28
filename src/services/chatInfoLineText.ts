/**
 * Small centred lines for shared chat settings ("Raihan changed the theme to Falgun").
 *
 * Works like the disappearing-messages timer: the phone that makes the change sends an encrypted
 * message with an invisible marker, and every app draws it as a system line instead of a bubble.
 * One-to-one chats have no server-written lines, so this is the only way that works in both kinds
 * of chat. Older apps show the readable text. A person's own photo stays on their phone, so it sends nothing.
 */

const MARK = '\u2063';
const THEME = `${MARK}🎨 Changed the theme to `;
const PAPER = `${MARK}🖼️ `;
const NICK = `${MARK}🏷️ `;
const QUICK = `${MARK}Changed the quick reaction to `;

const oneLine = (s: string) => s.replace(/\s+/g, ' ').trim();

export const themeLineText = (themeName: string): string => THEME + oneLine(themeName);

export const quickLineText = (emoji: string): string => QUICK + oneLine(emoji);

/** Null = the wallpaper was removed. */
export const wallpaperLineText = (name: string | null): string => PAPER + (name ? `Changed the wallpaper to ${oneLine(name)}` : 'Removed the wallpaper');

/** Who the nickname is for: the sender, the other person in a one-to-one chat, or a group member by name. */
export type NicknameTarget = 'me' | 'peer' | { name: string };

export function nicknameLineText(target: NicknameTarget, nickname: string): string {
  const nick = oneLine(nickname);
  const what = target === 'me' ? 'my nickname' : target === 'peer' ? 'your nickname' : `the nickname for ${oneLine(target.name)}`;
  return NICK + (nick ? `Set ${what} to ${nick}` : `Removed ${what}`);
}

/** The line to draw, or null when this is an ordinary message. */
export function chatInfoLine(text: unknown, byMe: boolean, name?: string | null, lang: string = 'en'): string | null {
  if (typeof text !== 'string' || !text.startsWith(MARK)) return null;
  const bn = lang === 'bn';
  const who = byMe ? (bn ? 'আপনি' : 'You') : name?.trim() || (bn ? 'কেউ' : 'Someone');
  if (text.startsWith(THEME)) {
    const theme = text.slice(THEME.length).trim();
    if (!theme) return null;
    return bn ? `${who} থিম বদলে ${theme} করেছেন` : `${who} changed the theme to ${theme}`;
  }
  if (text.startsWith(QUICK)) {
    const emoji = text.slice(QUICK.length).trim();
    if (!emoji) return null;
    return bn ? `${who} কুইক রিঅ্যাকশন বদলে ${emoji} করেছেন` : `${who} changed the quick reaction to ${emoji}`;
  }
  if (text.startsWith(PAPER)) {
    const p = /^(?:Removed the wallpaper|Changed the wallpaper to (.+))$/.exec(text.slice(PAPER.length).trim());
    if (!p) return null;
    if (bn) return p[1] ? `${who} ওয়ালপেপার বদলে ${p[1]} করেছেন` : `${who} ওয়ালপেপার সরিয়েছেন`;
    return p[1] ? `${who} changed the wallpaper to ${p[1]}` : `${who} removed the wallpaper`;
  }
  if (!text.startsWith(NICK)) return null;
  const m = /^(?:Set|Removed) (my nickname|your nickname|the nickname for (.+?))(?: to (.+))?$/.exec(text.slice(NICK.length).trim());
  if (!m) return null;
  const nick = m[3];
  if (bn) {
    const whose = m[2] ? `${m[2]}-এর` : m[1] === 'my nickname' ? 'নিজের' : byMe ? 'অন্যজনের' : 'আপনার';
    return nick ? `${who} ${whose} ডাকনাম দিয়েছেন ${nick}` : `${who} ${whose} ডাকনাম সরিয়েছেন`;
  }
  const whose = m[2] ? `the nickname for ${m[2]}` : m[1] === 'my nickname' ? `${byMe ? 'your' : 'their'} own nickname` : byMe ? 'their nickname' : 'your nickname';
  return nick ? `${who} set ${whose} to ${nick}` : `${who} removed ${whose}`;
}
