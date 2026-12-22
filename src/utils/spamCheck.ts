// Mirrors post4-blood-backend src/common/utils/spamCheck.ts. The server cannot read
// encrypted messages, so the same rules run here on the decrypted text.
const LINK = /(https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(com|net|org|info|io|me|xyz|top|club|online|site|shop|link|ly|bd|in|co)\b(\/\S*)?/i;
// Nine or more digits, Latin or Bangla, allowing the usual separators.
const PHONE = /(?:[0-9\u09e6-\u09ef][\s().-]{0,2}){9,}/;
const WORDS =
  /\b(crypto|bitcoin|btc|usdt|forex|invest(ing|ment|or)?|lottery|jackpot|you (have )?won|gift ?card|loan offer|double your money|send( me)? money|cash ?out|b-?kash|nagad|otp|verification code|earn (money|\$|tk|taka)|work from home)\b|বিকাশ|নগদ (নাম্বার|নম্বর)|লটারি|বিনিয়োগ|টাকা পাঠা/i;

/** Media and card messages are bare URLs: not something the person typed. */
const ATTACHMENT = /^(https?|file):\/\/\S+\.(jpe?g|png|gif|webp|heic|mp4|mov|m4a|aac|mp3|wav|pdf)(\?\S*)?$/i;

export function looksLikeSpam(text: unknown): boolean {
  if (typeof text !== 'string' || !text || ATTACHMENT.test(text.trim())) return false;
  return LINK.test(text) || PHONE.test(text) || WORDS.test(text);
}
