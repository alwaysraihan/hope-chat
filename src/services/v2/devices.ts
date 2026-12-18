import { Platform } from 'react-native';
import { V2_MOCKS_ENABLED } from './mockFlag';

/**
 * Adapter for Devices and sessions. The backend has no session list yet, so
 * only "this phone" is real. Other devices are sample data in debug builds
 * only; release builds show this phone alone.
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

// MOCK(backend): GET /api/v1/auth/sessions -> { sessions:[{id,deviceName,city,lastUsedAt,current}] }
export async function listOtherDevices(): Promise<DeviceSession[]> {
  if (!V2_MOCKS_ENABLED) return [];
  if (!mockOthers) {
    mockOthers = [{ id: 's1', name: 'HopeChat Web · Chrome', place: 'Dhaka', lastUsed: 'last used yesterday', kind: 'web' }];
  }
  return [...mockOthers];
}

// MOCK(backend): DELETE /api/v1/auth/sessions/:id (revokes that device's refresh token)
export async function signOutDevice(id: string): Promise<boolean> {
  if (!V2_MOCKS_ENABLED) return false;
  mockOthers = (mockOthers ?? []).filter(d => d.id !== id);
  return true;
}
