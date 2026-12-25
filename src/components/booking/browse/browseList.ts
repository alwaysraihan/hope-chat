import { isBookingActive, type CallBooking, type PremiumCard, type PremiumDirectory } from '../../../services/premiumCallService';

/** Chip ids that are not admin categories (those are positive numbers). */
export const ALL = -1;
export const WISH = -2;
export const ANYTIME = -3;
export const CALL = -4;

/** Cards added each time the list is scrolled to its end. Even, so rows stay full. */
export const PAGE = 12;

/** The people for a chip and a search, in the server's order. Search covers everyone in the chip, not just the cards on screen. */
export function browseCards(dir: PremiumDirectory | null, chip: number, query: string): PremiumCard[] {
  if (!dir) return [];
  const category = chip > 0 ? dir.categories.find(c => c.id === chip) : undefined;
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  // A person's categories are searchable too: "doctor" finds doctors who left their expertise empty.
  const catNames = new Map<string, string>();
  if (words.length)
    for (const c of dir.categories) for (const id of c.members) catNames.set(id, `${catNames.get(id) ?? ''} ${c.name} ${c.nameBn ?? ''}`);
  return (category?.members ?? dir.all)
    .map(id => dir.profiles[id])
    .filter((c): c is PremiumCard => !!c)
    .filter(c => (chip === WISH ? c.hopeWishPrice != null : chip === CALL ? c.fromPrice != null : chip === ANYTIME ? c.anytime && c.fromPrice != null : true))
    .filter(c => {
      if (!words.length) return true;
      const text = `${c.name.normalize('NFKC')} ${c.username ?? ''} ${c.expertise.join(' ')} ${catNames.get(c.userId) ?? ''}`.toLowerCase();
      return words.every(w => text.includes(w));
    });
}

/** Their expertise, else the admin's category, else nothing. "Other" says nothing, so it is left out. */
export function roleOf(dir: PremiumDirectory | null, card: PremiumCard, bn: boolean): string | null {
  const skill = card.expertise.find(e => !/^others?$/i.test(e.trim()));
  if (skill) return skill;
  const c = dir?.categories.find(x => x.members.includes(card.userId));
  return c ? (bn && c.nameBn ? c.nameBn : c.name) : null;
}

/** The soonest call still ahead (or running). A Hope Wish has no hour to turn up for, so it does not count. */
export function nextCall(bookings: CallBooking[], now = Date.now()): CallBooking | null {
  const calls = bookings.filter(b => !b.isHopeWish && Number.isFinite(Date.parse(b.scheduledAt)) && isBookingActive(b, now));
  return calls.sort((a, b) => Date.parse(a.scheduledAt) - Date.parse(b.scheduledAt))[0] ?? null;
}
