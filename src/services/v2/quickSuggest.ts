/**
 * Automatic quick-reply suggestions. Pure: the time and the phone's own usage
 * record go in, at most a few short lines come out. Nothing here is sent anywhere.
 */

export type Slot = 'dawn' | 'morning' | 'work' | 'noon' | 'afternoon' | 'evening' | 'night' | 'late';
export type SuggestLang = 'en' | 'bn';
/** How often a suggestion was picked, when last, and in which part of the day. Holds ids only, never message text. */
export type Usage = Record<string, { n: number; last: number; slots: Partial<Record<Slot, number>> }>;
export type Suggestion = { id: string; text: string };

type Item = { id: string; en: string; bn: string; slots: Slot[]; also?: string[] };

const ALL: Slot[] = ['dawn', 'morning', 'work', 'noon', 'afternoon', 'evening', 'night', 'late'];
const PRAYER_ID = 'prayer';

const PRAYER: Item = {
  id: PRAYER_ID, slots: ALL,
  en: 'Going to pray now, I’ll call you later', bn: 'এখন নামাজ পড়ব, পরে কল দেব',
  also: ['Ekhon namaz porbo, pore call dibo'],
};
const JUMMA_PRAYER: Item = {
  id: PRAYER_ID, slots: ALL,
  en: 'Going for Jumma, talk after', bn: 'জুম্মা পড়তে যাচ্ছি, পরে কথা বলি',
  also: ['Jumma porte jacchi, pore kotha boli'],
};

const ITEMS: Item[] = [
  { id: 'jumma_greet', en: 'Jumma Mubarak', bn: 'জুম্মা মোবারক', slots: ['morning', 'work', 'noon'] },
  { id: 'good_morning', en: 'Good morning', bn: 'শুভ সকাল', slots: ['dawn', 'morning'] },
  { id: 'just_woke', en: 'Just woke up, replying soon', bn: 'মাত্র ঘুম থেকে উঠলাম, একটু পরে জানাচ্ছি', slots: ['dawn', 'morning'] },
  { id: 'on_way', en: 'I’m on my way', bn: 'রাস্তায় আছি', slots: ['morning', 'evening'] },
  { id: 'at_work', en: 'At work, I’ll message later', bn: 'কাজে আছি, পরে মেসেজ দিচ্ছি', slots: ['work', 'afternoon'] },
  { id: 'meeting', en: 'In a meeting, talk later', bn: 'মিটিং-এ আছি, পরে বলছি', slots: ['work', 'afternoon'], also: ['Meeting e achhi, pore bolchi'] },
  { id: 'busy', en: 'I’m busy right now, talk later', bn: 'আমি এখন ব্যস্ত, পরে কথা বলি', slots: ['work', 'noon', 'afternoon'], also: ['Ami ekhon busy, pore kotha boli'] },
  { id: 'lunch', en: 'Having lunch', bn: 'দুপুরের খাবার খাচ্ছি', slots: ['noon'] },
  { id: 'eaten', en: 'Have you eaten?', bn: 'খেয়েছেন?', slots: ['noon', 'night'] },
  { id: 'call_soon', en: 'I’ll call you in a bit', bn: 'একটু পরে কল দিচ্ছি', slots: ['afternoon', 'evening'] },
  { id: 'free_now', en: 'I’m free now, call me', bn: 'এখন ফ্রি আছি, কল দিন', slots: ['evening', 'night'] },
  { id: 'home', en: 'Reached home', bn: 'বাসায় পৌঁছেছি', slots: ['evening', 'night'] },
  { id: 'dinner', en: 'Having dinner', bn: 'রাতের খাবার খাচ্ছি', slots: ['night'] },
  { id: 'good_night', en: 'Good night', bn: 'শুভ রাত্রি', slots: ['night', 'late'] },
  { id: 'sleeping', en: 'Going to sleep, talk tomorrow', bn: 'ঘুমাতে যাচ্ছি, কাল কথা হবে', slots: ['night', 'late'] },
  { id: 'urgent', en: 'Is it urgent?', bn: 'জরুরি কিছু?', slots: ['late'] },
  { id: 'thanks', en: 'Okay, thank you', bn: 'ঠিক আছে, ধন্যবাদ', slots: ALL, also: ['Ok, dhonnobad'] },
];

/** Local time of day. */
export function slotOf(d: Date): Slot {
  const h = d.getHours();
  if (h < 4) return 'late';
  if (h < 7) return 'dawn';
  if (h < 10) return 'morning';
  if (h < 12) return 'work';
  if (h < 14) return 'noon';
  if (h < 17) return 'afternoon';
  if (h < 20) return 'evening';
  if (h < 23) return 'night';
  return 'late';
}

// Minutes after midnight: around fajr, zuhr, asr, maghrib and isha.
const PRAYER_WINDOWS = [[270, 345], [765, 840], [960, 1020], [1050, 1140], [1185, 1260]];

/** The one prayer line for this moment, or null outside prayer hours. Friday midday is Jumma. */
function prayerNow(d: Date): Item | null {
  const m = d.getHours() * 60 + d.getMinutes();
  if (d.getDay() === 5 && m >= 720 && m < 840) return JUMMA_PRAYER;
  return PRAYER_WINDOWS.some(([a, b]) => m >= a && m < b) ? PRAYER : null;
}

const norm = (s: string) => s.toLowerCase().replace(/[.,!?’'।]/g, '').replace(/\s+/g, ' ').trim();
const variants = (i: Item) => [i.en, i.bn, ...(i.also ?? [])].map(norm);
const PRAYER_WORDS = /namaz|namaj|নামাজ|নামায|jumm?a|জুম্মা|\bpray/i;

/** Remember that a reply was used. Text that matches no suggestion is not recorded at all. */
export function recordPick(usage: Usage, text: string, now: Date): Usage {
  const key = norm(text);
  const item = [PRAYER, JUMMA_PRAYER, ...ITEMS].find(i => variants(i).includes(key));
  if (!item) return usage;
  const old = usage[item.id] ?? { n: 0, last: 0, slots: {} };
  const slot = slotOf(now);
  return {
    ...usage,
    [item.id]: { n: Math.min(old.n + 1, 999), last: now.getTime(), slots: { ...old.slots, [slot]: Math.min((old.slots[slot] ?? 0) + 1, 99) } },
  };
}

export function suggestReplies(o: { now: Date; lang: SuggestLang; own: string[]; usage: Usage; limit?: number }): Suggestion[] {
  const { now, lang, own, usage, limit = 4 } = o;
  const slot = slotOf(now);
  const friday = now.getDay() === 5;
  const mine = new Set(own.map(norm));
  const prayer = own.some(s => PRAYER_WORDS.test(s)) ? null : prayerNow(now);

  const score = (i: Item, listed: boolean) => {
    const u = usage[i.id];
    const age = u ? now.getTime() - u.last : Infinity;
    return (listed ? 2 : 0)
      + (i.id === 'thanks' ? -1 : 0)
      + (i.id === 'jumma_greet' ? 1 : 0)
      + Math.min(u?.n ?? 0, 10) * 0.2
      + Math.min(u?.slots[slot] ?? 0, 5) * 0.8
      + (age < 86_400_000 ? 0.6 : age < 7 * 86_400_000 ? 0.3 : 0);
  };

  const ranked = [...ITEMS, ...(prayer ? [prayer] : [])]
    .filter(i => !variants(i).some(v => mine.has(v)))
    .filter(i => i.id !== 'jumma_greet' || friday)
    // Fits the hour, or the user keeps picking it at this hour anyway.
    .map(i => ({ i, listed: i.slots.includes(slot) }))
    .filter(x => x.listed || (usage[x.i.id]?.slots[slot] ?? 0) >= 3)
    .map(x => ({ i: x.i, s: score(x.i, x.listed) }))
    .sort((a, b) => b.s - a.s)
    .map(x => x.i);

  // A prayer line nobody has ever used goes to the very end; a used one competes like the rest.
  let top: Item[];
  const p = ranked.find(i => i.id === PRAYER_ID);
  if (p && !usage[PRAYER_ID]?.n) top = [...ranked.filter(i => i !== p).slice(0, limit - 1), p];
  else top = ranked.slice(0, limit);

  return top.map(i => ({ id: i.id, text: lang === 'bn' ? i.bn : i.en }));
}
