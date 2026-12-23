/** Connects CallKeyExchange (what the phones say to each other) to a LiveKit room (what gets encrypted). */
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { RNE2EEManager, RNKeyProvider } from '@livekit/react-native';
import { ConnectionState, Room, RoomEvent, type RemoteParticipant, type RoomOptions } from 'livekit-client';

import { shouldEncryptOutgoingMessages } from '../chatPrefs';
import { readCachedGroupMembers } from '../e2ee/groupMemberCache';
import { fetchMemberDevices } from '../e2ee/groupSenderKeys';
import { deviceId, identityPrivateKey } from '../e2ee/identity';
import { CallKeyExchange } from '../e2ee/callKeys';
import { cachedPeerBundles } from '../e2ee/peerSession';
import { bundleSupportsMedia } from '../e2ee/x3dh';
import { currentSession } from '../notifications/notificationReply';

const TOPIC = 'hopechat.call_keys';

let active: { exchange: CallKeyExchange; people: Set<string>; blocked: boolean } | null = null;
let secure = false;
const listeners = new Set<() => void>();
const setSecure = (v: boolean) => {
  if (v === secure) return;
  secure = v;
  listeners.forEach(l => l());
};

/** Is the call on screen end-to-end encrypted right now, both ways, with everyone in it? */
export function useCallIsEncrypted(): boolean {
  return useSyncExternalStore(l => { listeners.add(l); return () => void listeners.delete(l); }, () => secure);
}

async function allSupport(userIds: string[]): Promise<boolean> {
  const token = currentSession()?.token;
  if (!token || userIds.length === 0) return false;
  const devices = await fetchMemberDevices(token, userIds);
  return !!devices && userIds.every(u => (devices[u]?.length ?? 0) > 0 && devices[u]!.every(bundleSupportsMedia));
}

/**
 * Before someone new is rung into this call. An older app would end the call for them on receiving encrypted media, so
 * the call goes back to ordinary encryption first when their phone is not known to support it.
 */
export async function prepareCallForNewPerson(userId: string | null | undefined): Promise<void> {
  const call = active;
  if (!call) return;
  if (userId && (await allSupport([userId]))) call.people.add(userId);
  else {
    call.blocked = true; // for the rest of the call, also if the first check is still running
    await call.exchange.allow(false);
  }
}

export type CallPeople = { isGroup: boolean; conversationId?: string | number | null; peerUserId?: string | null };

/** The room for a call screen. Encryption turns on by itself once everyone's keys are exchanged. */
export function useEncryptedCallRoom(name: string | undefined, me: string | undefined, people: CallPeople, options: () => Partial<RoomOptions>): Room {
  const [{ room, keys }] = useState(() => {
    const provider = new RNKeyProvider({ sharedKey: false });
    // `e2ee`, not `encryption`: the latter would also encrypt the data channel the keys are exchanged on.
    return { room: new Room({ ...options(), e2ee: { keyProvider: provider, e2eeManager: new RNE2EEManager(provider) } }), keys: provider };
  });
  const { isGroup, conversationId, peerUserId } = people;
  const expected = useMemo(
    () => (isGroup ? readCachedGroupMembers(String(conversationId ?? '')) ?? [] : peerUserId ? [peerUserId] : []).map(String).filter(u => u !== me),
    [isGroup, conversationId, peerUserId, me],
  );

  useEffect(() => {
    if (!name || !me || !shouldEncryptOutgoingMessages()) return;
    const known = new Set<string>();
    const exchange = new CallKeyExchange({
      room: name,
      me: { userId: me, deviceId: deviceId(), identityPrivate: identityPrivateKey() },
      async identityOf(userId, device) {
        // The key this phone already trusts for that device wins over whatever the server says now.
        const pinned = cachedPeerBundles(userId).find(b => b.deviceId === device);
        if (pinned) return pinned.identityKey;
        const token = currentSession()?.token;
        const list = token ? (await fetchMemberDevices(token, [userId]))?.[userId] : null;
        return list?.find(b => b.deviceId === device)?.identityKey ?? null;
      },
      send: note => {
        // Never before the room is connected: LiveKit remembers that failure and refuses every later note in the call.
        if (room.state !== ConnectionState.Connected) return;
        room.localParticipant.publishData(new Uint8Array(note), { reliable: true, topic: TOPIC }).catch(() => undefined);
      },
      setMediaKey: (userId, key) => keys.setKey(userId, key, 0),
      setEnabled: on => room.setE2EEEnabled(on),
      onChange: setSecure,
    });
    const call = { exchange, people: known, blocked: false };
    active = call;
    void allSupport([...expected, me]).then(ok => {
      if (!ok || call.blocked) return;
      expected.forEach(u => known.add(u));
      return exchange.allow(true);
    });
    const sync = () => {
      const now = [...room.remoteParticipants.values()].map(p => p.identity);
      // Someone we did not expect: only stay encrypted when their phone supports it too.
      for (const u of now) if (!known.has(u)) void prepareCallForNewPerson(u);
      void exchange.setPeople(now);
    };
    const onData = (note: Uint8Array, from?: RemoteParticipant, _kind?: unknown, topic?: string) => {
      if (topic === TOPIC && from) void exchange.receive(from.identity, note);
    };
    const events = [RoomEvent.Connected, RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected, RoomEvent.Reconnected] as const;
    events.forEach(e => room.on(e, sync));
    room.on(RoomEvent.DataReceived, onData);
    const timer = setInterval(() => exchange.retry(), 1500);
    return () => {
      clearInterval(timer);
      events.forEach(e => room.off(e, sync));
      room.off(RoomEvent.DataReceived, onData);
      exchange.close();
      if (active === call) {
        active = null;
        setSecure(false);
      }
    };
  }, [name, me, expected, room, keys]);

  return room;
}
