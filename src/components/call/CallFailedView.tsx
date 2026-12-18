import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import CallBackdrop from './CallBackdrop';
import CallHeader from './CallHeader';

type Props = {
  name: string;
  avatarUrl?: string | null;
  onCallAgain: () => void;
  onClose: () => void;
};

/** Plain-words failure with one main action. No error codes. */
const CallFailedView: React.FC<Props> = ({ name, avatarUrl, onCallAgain, onClose }) => (
  <View style={StyleSheet.absoluteFill}>
    <CallBackdrop avatarUrl={avatarUrl} />
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <CallHeader name={name} status="Couldn’t connect">
        <Text style={styles.body}>Check your internet connection and try again.</Text>
      </CallHeader>
      <View style={styles.actions}>
        <TouchableOpacity
          style={styles.primary}
          onPress={onCallAgain}
          accessibilityRole="button"
          accessibilityLabel="Call again"
        >
          <Text style={styles.primaryText}>Call again</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.close} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close">
          <Text style={styles.closeText}>Close</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  </View>
);

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 32, paddingBottom: 24 },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 14, lineHeight: 20, textAlign: 'center', marginTop: 10, marginHorizontal: 8 },
  actions: { gap: 12 },
  primary: { height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#111', fontWeight: '700', fontSize: 16 },
  close: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  closeText: { color: 'rgba(255,255,255,0.9)', fontSize: 15 },
});
export default CallFailedView;
