import { V2_MOCKS_ENABLED } from './mockFlag';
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

// MOCK(backend): GET /api/v1/notifications?category=calls|bookings|requests|chithi
// returning { id, category, created_at, actor, text, action: { label, route, params } }[]
// (missed calls, booking confirmations / reminders, group join requests, new sealed Chithi).
export async function fetchMockAlerts(): Promise<MockAlert[]> {
  if (!V2_MOCKS_ENABLED) return [];
  return [
    { id: 'm1', category: 'bookings', text: '*Dr. Farhana Kabir* confirmed your call for 7:30 PM', agoMin: 60, actionLabel: 'Join', route: 'BookingWaitingRoom', tone: 'primary' },
    { id: 'm2', category: 'calls', text: '*Tanvir Ahmed* missed call', agoMin: 120, actionLabel: 'Call back', route: 'NewChat' },
    { id: 'm3', category: 'requests', text: '*Rafi Hasan* wants to join *DU Batch 19*', agoMin: 180, actionLabel: 'Review', route: 'NewChat' },
    { id: 'm4', category: 'chithi', text: 'You have a new *Chithi*. It’s sealed.', agoMin: 300, actionLabel: 'Open', route: 'Chirkut' },
    { id: 'm5', category: 'bookings', text: '*Sadia Islam* delivered your Hope Wish video', agoMin: 60 * 24 * 3, actionLabel: 'Rate', route: 'BookingRate' },
  ];
}
