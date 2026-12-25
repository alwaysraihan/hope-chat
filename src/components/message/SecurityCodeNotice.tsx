import React, { useSyncExternalStore } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Smartphone, X } from 'lucide-react-native';

import { useColors } from '../../context/ThemeContext';
import { useT } from '../../hooks/useT';
import { acknowledgeSecurityCode, onSecurityCodeChange, securityCodeChanged } from '../../services/e2ee/safetyNumber';

/**
 * Under the chat header when this person's keys changed, until it has been looked at or closed. Nearly always a new
 * phone, so it reads as news and says the chat is safe; it stays because the rare other reason is someone in between.
 */
const SecurityCodeNotice: React.FC<{ peerUserId: string; peerName: string; onVerify: () => void }> = ({ peerUserId, peerName, onVerify }) => {
  const c = useColors();
  const t = useT();
  const changed = useSyncExternalStore(onSecurityCodeChange, () => securityCodeChanged(peerUserId));
  if (!changed) return null;
  return (
    <View style={[s.row, { backgroundColor: c.surface2 }]}>
      <Smartphone size={18} color={c.textSecondary} />
      <Text style={[s.text, { color: c.textSecondary }]}>
        {t.code_notice.replace('{name}', () => peerName.trim().split(/\s+/)[0] || peerName)}{' '}
        <Text
          style={{ color: c.primary, fontWeight: '600' }}
          accessibilityRole="button"
          onPress={() => { acknowledgeSecurityCode(peerUserId); onVerify(); }}
        >
          {t.code_notice_check}
        </Text>
      </Text>
      <Pressable onPress={() => acknowledgeSecurityCode(peerUserId)} hitSlop={14} accessibilityRole="button" accessibilityLabel="Close">
        <X size={18} color={c.textSecondary} />
      </Pressable>
    </View>
  );
};
export default SecurityCodeNotice;

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 10 },
  text: { flex: 1, fontSize: 13.5, lineHeight: 18 },
});
