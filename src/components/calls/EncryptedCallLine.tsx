import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Lock } from 'lucide-react-native';

import { useCallIsEncrypted } from '../../services/livekit/callEncryption';

/** Shown only while the call really is end-to-end encrypted with everyone in it. */
const EncryptedCallLine: React.FC = () => {
  if (!useCallIsEncrypted()) return null;
  return (
    <View style={s.row} accessible accessibilityLabel="End-to-end encrypted">
      <Lock size={12} color="rgba(255,255,255,0.85)" />
      <Text style={s.text}>End-to-end encrypted</Text>
    </View>
  );
};
export default EncryptedCallLine;

const s = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 4 },
  text: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5 },
});
