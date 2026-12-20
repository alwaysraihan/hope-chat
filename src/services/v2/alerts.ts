import { V2_MOCKS_ENABLED } from './mockFlag';
import { v2Request } from './v2Http';
/**
 * HopeChat 2.0 Alerts: categories the notifications backend does not emit yet
 * (calls, bookings, group requests, Chithi). Hopenity notifications still come from
 * /api/v1/notifications; these are merged in by NotificationsScreen.
 */
export type AlertCategory = 'calls' | 'bookings' | 'requests' | 'chithi';

export type MockAlert = {
  id: string;
  category: AlertCategory;
  /** Plain text; `*bold*` segments are rendered bold. */
  text: string;
  /** Minutes before now. */
  agoMin: number;
  actionLabel: string;
  /** Route to open when the inline action is tapped. */
  route: string;
  params?: Record<string, unknown>;
  tone?: 'primary' | 'secondary';
};

const CATS: AlertCategory[] = ['calls', 'bookings', 'requests', 'chithi'];

/** Server notification row -> alert (guide section 8). Rows with an unknown category or no action are dropped. Pure. */
export function mapAlert(x: any, now = Date.now()): MockAlert | null {
  if (!x || x.id == null || !CATS.includes(x.category)) return null;
  const act = x.action;
  if (!act?.label || !act?.route) return null;
  const t = new Date(String(x.created_at ?? x.createdAt)).getTime();
  const actor = x.actor?.name ? String(x.actor.name) : '';
  const text = String(x.text ?? '');
  return {
    id: String(x.id),
    category: x.category,
    // The server text is plain; bold the actor's name when the text starts with it.
    text: actor && text.startsWith(actor) ? `*${actor}*${text.slice(actor.length)}` : text,
    agoMin: Number.isFinite(t) ? Math.max(0, Math.round((now - t) / 60_000)) : 0,
    actionLabel: String(act.label),
    route: String(act.route),
    params: act.params && typeof act.params === 'object' ? act.params : undefined,
    tone: x.category === 'bookings' ? 'primary' : 'secondary',
  };
}

// GET /api/v2/alerts?category=calls|bookings|requests|chithi (one request per category).
export async function fetchMockAlerts(): Promise<MockAlert[]> {
  const replies = await Promise.all(CATS.map(c => v2Request('GET', `/api/v2/alerts?category=${c}`)));
  const live = replies.some(r => r.ok);
  if (live) {
    const seen = new Set<string>();
    const out: MockAlert[] = [];
    for (const r of replies) {
      const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.items) ? r.data.items : Array.isArray(r.data?.notifications) ? r.data.notifications : [];
      for (const row of rows) {
        const a = mapAlert(row);
        if (a && !seen.has(a.id)) { seen.add(a.id); out.push(a); }
      }
    }
    return out.sort((a, b) => a.agoMin - b.agoMin);
  }
  if (!V2_MOCKS_ENABLED || !replies.every(r => r.unavailable)) return [];
  return [
    { id: 'm1', category: 'bookings', text: '*Dr. Farhana Kabir* confirmed your call for 7:30 PM', agoMin: 60, actionLabel: 'Join', route: 'BookingWaitingRoom', tone: 'primary' },
    { id: 'm2', category: 'calls', text: '*Tanvir Ahmed* missed call', agoMin: 120, actionLabel: 'Call back', route: 'NewChat' },
    { id: 'm3', category: 'requests', text: '*Rafi Hasan* wants to join *DU Batch 19*', agoMin: 180, actionLabel: 'Review', route: 'NewChat' },
    { id: 'm4', category: 'chithi', text: 'You have a new *Chithi*. It’s sealed.', agoMin: 300, actionLabel: 'Open', route: 'Chirkut' },
    { id: 'm5', category: 'bookings', text: '*Sadia Islam* delivered your Hope Wish video', agoMin: 60 * 24 * 3, actionLabel: 'Rate', route: 'BookingRate' },
  ];
}

// POST /api/v2/alerts/read: marks alerts read. Resolves false when the server has no such endpoint.
export async function markAlertsRead(ids?: string[]): Promise<boolean> {
  const r = await v2Request('POST', '/api/v2/alerts/read', ids ? { ids } : {});
  return r.ok;
}
