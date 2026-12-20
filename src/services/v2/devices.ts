import { Platform } from 'react-native';
import { V2_MOCKS_ENABLED } from './mockFlag';
import { enc, v2Request } from './v2Http';

/**
 * Adapter for Devices and sessions (GET/DELETE /api/v1/auth/sessions). "This phone" is
 * built locally. Other devices come from the server; sample data shows in debug builds
 * only while the endpoint is missing.
 */
export type DeviceSession = {
  id: string;
  /** e.g. "HopeChat Web · Chrome" */
  name: string;
  place?: string;
  /** Human text, e.g. "last used yesterday". */
  lastUsed?: string;
  kind: 'phone' | 'web';
};

export function getThisDevice(): DeviceSession {
  return {
    id: 'this',
    name: Platform.OS === 'ios' ? 'This iPhone' : 'This Android phone',
    lastUsed: 'Active now',
    kind: 'phone',
  };
}

let mockOthers: DeviceSession[] | null = null;

function agoText(iso: unknown, now = Date.now()): string | undefined {
  const t = new Date(String(iso)).getTime();
  if (!Number.isFinite(t)) return undefined;
  const m = Math.max(0, Math.round((now - t) / 60_000));
  if (m < 2) return 'Active now';
  if (m < 60) return `last used ${m} minutes ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `last used ${h} hour${h === 1 ? '' : 's'} ago`;
  const d = Math.round(h / 24);
  return d === 1 ? 'last used yesterday' : `last used ${d} days ago`;
}

/** Server session row -> device. The row for this phone (`current`) is dropped. Pure. */
export function mapSession(x: any, now = Date.now()): DeviceSession | null {
  if (!x || x.id == null || x.current === true) return null;
  const platform = String(x.platform ?? '').toLowerCase();
  return {
    id: String(x.id),
    name: String(x.deviceName || 'Another device'),
    place: x.city ? String(x.city) : undefined,
    lastUsed: agoText(x.lastUsedAt, now),
    kind: platform === 'web' || platform === 'desktop' ? 'web' : 'phone',
  };
}

// GET /api/v1/auth/sessions -> [{ id, deviceName, platform, city, lastUsedAt, current }]
export async function listOtherDevices(): Promise<DeviceSession[]> {
  const r = await v2Request('GET', '/api/v1/auth/sessions');
  if (r.ok) {
    const rows = Array.isArray(r.data) ? r.data : Array.isArray(r.data?.sessions) ? r.data.sessions : [];
    return rows.map((x: any) => mapSession(x)).filter(Boolean) as DeviceSession[];
  }
  if (!r.unavailable || !V2_MOCKS_ENABLED) return [];
  if (!mockOthers) {
    mockOthers = [{ id: 's1', name: 'HopeChat Web · Chrome', place: 'Dhaka', lastUsed: 'last used yesterday', kind: 'web' }];
  }
  return [...mockOthers];
}

// DELETE /api/v1/auth/sessions/:id (revokes that device's tokens)
export async function signOutDevice(id: string): Promise<boolean> {
  const r = await v2Request('DELETE', `/api/v1/auth/sessions/${enc(id)}`);
  if (r.ok) return true;
  if (!r.unavailable || !V2_MOCKS_ENABLED) return false;
  mockOthers = (mockOthers ?? []).filter(d => d.id !== id);
  return true;
}
