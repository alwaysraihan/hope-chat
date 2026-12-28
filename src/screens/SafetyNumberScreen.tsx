/**
 * Safety number — verify you are talking to the right person.
 *
 * X3DH authenticates a peer against the identity key the SERVER handed you. A
 * malicious or compromised server can hand you its own key instead, sit in the
 * middle, and every signature still verifies. Comparing this number out of
 * band (aloud, or in person) is the only thing that closes that hole.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { useNavigation, useRoute } from '@react-navigation/native';

import { useColors } from '../hooks/useColors';
import { NavHeader } from '../ui';
import { acknowledgeSecurityCode, knownPeerIdentity, safetyNumber, securityCodeChanged } from '../services/e2ee/safetyNumber';

type Params = { peerUserId?: string; peerName?: string };

const N = 21; // modules per side

/**
 * Decorative code derived from the digits: the same number always draws the
 * same pattern, so a mismatch is also visible at a glance. It is NOT a
 * scannable QR code (no encoder is bundled yet).
 */
function pattern(digits: string): boolean[] {
  const d = digits.replace(/\D/g, '');
  let seed = 0;
  for (let i = 0; i < d.length; i++) seed = (seed * 31 + d.charCodeAt(i)) >>> 0;
  const out: boolean[] = [];
  for (let i = 0; i < N * N; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    out.push((seed >>> 16) % 2 === 0);
  }
  const finder = (ox: number, oy: number) => {
    for (let y = 0; y < 7; y++) for (let x = 0; x < 7; x++) {
      const edge = x === 0 || y === 0 || x === 6 || y === 6;
      const core = x >= 2 && x <= 4 && y >= 2 && y <= 4;
      out[(oy + y) * N + ox + x] = edge || core;
    }
  };
  finder(0, 0); finder(N - 7, 0); finder(0, N - 7);
  return out;
}

export const SafetyNumberScreen: React.FC = () => {
  const c = useColors();
  const navigation = useNavigation();
  const route = useRoute();
  const { peerUserId, peerName } = (route.params ?? {}) as Params;

  const identityKey = peerUserId ? knownPeerIdentity(peerUserId) : null;
  const number = useMemo(() => (identityKey ? safetyNumber(identityKey) : ''), [identityKey]);
  const groups = useMemo(() => {
    const digits = number.replace(/\D/g, '');
    const g = digits.match(/.{1,5}/g) ?? [];
    const rows: string[] = [];
    for (let i = 0; i < g.length; i += 3) rows.push(g.slice(i, i + 3).join(' '));
    return rows;
  }, [number]);
  // Said here, where the code can be compared, and not in the chat: it is nearly always just a new phone.
  const [changed] = useState(() => securityCodeChanged(peerUserId));
  useEffect(() => { if (peerUserId) acknowledgeSecurityCode(peerUserId); }, [peerUserId]);
  const cells = useMemo(() => pattern(number), [number]);
  const who = peerName?.trim() || 'this contact';

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Verify Encryption" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        {number ? (
          <>
            <View style={{ marginHorizontal: 14, marginTop: 8, borderRadius: 24, backgroundColor: c.cardBg, padding: 20, alignItems: 'center' }}>
              <View style={{ padding: 10, borderRadius: 18, backgroundColor: '#fff' }}>
                <Svg width={160} height={160} viewBox={`0 0 ${N} ${N}`}>
                  {cells.map((on, i) => on ? (
                    <Rect key={i} x={i % N} y={Math.floor(i / N)} width={1} height={1} fill="#14141A" />
                  ) : null)}
                </Svg>
              </View>
              <View style={{ marginTop: 16 }} accessibilityLabel="Security code">
                {groups.map((row, i) => (
                  <Text
                    key={i}
                    selectable
                    style={{ fontSize: 18, lineHeight: 31, fontWeight: '600', letterSpacing: 1.5, color: c.textPrimary, textAlign: 'center', fontVariant: ['tabular-nums'] }}
                  >
                    {row}
                  </Text>
                ))}
              </View>
            </View>
            <Text style={{ paddingHorizontal: 24, paddingTop: 14, fontSize: 14, lineHeight: 21, color: c.textSecondary, textAlign: 'center' }}>
              {changed ? 'This code is new since you last checked it here. ' : ''}If these numbers match on {who}'s phone, the keys on your two phones are the right ones. Read them aloud on a call, or compare side by side in person.
            </Text>
            <Text style={{ paddingHorizontal: 24, paddingTop: 12, fontSize: 13, lineHeight: 19, color: c.textSecondary, textAlign: 'center' }}>
              If they do NOT match, someone may be intercepting this conversation. Stop sending anything sensitive and contact {who} another way. The code also changes if {who} reinstalls the app or switches phone, so check again when it does.
            </Text>
          </>
        ) : (
          <Text style={{ padding: 24, fontSize: 14, lineHeight: 21, color: c.textSecondary }}>
            No security code yet. It appears once {who} has sent or received an encrypted message on this device.
          </Text>
        )}
      </ScrollView>
    </View>
  );
};

export default SafetyNumberScreen;
