import React from 'react';
import { Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Camera, MicOff } from 'lucide-react-native';
import CallBackdrop from './CallBackdrop';

type Props = {
  peerName: string;
  kind: 'audio' | 'video';
  avatarUrl?: string | null;
  onNotNow: () => void;
};

/** Shown when iOS/Android blocks the microphone or camera. One button opens Settings. */
const CallPermissionView: React.FC<Props> = ({ peerName, kind, avatarUrl, onNotNow }) => {
  const Icon = kind === 'video' ? Camera : MicOff;
  return (
    <View style={StyleSheet.absoluteFill}>
      <CallBackdrop avatarUrl={avatarUrl} />
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.top}>
          <View style={styles.icon}>
            <Icon size={38} color="#fff" />
          </View>
          <Text style={styles.title} accessibilityRole="header">
            {kind === 'video' ? 'HopeChat can’t use your camera or microphone' : 'HopeChat can’t use your microphone'}
          </Text>
          <Text style={styles.body}>
            {`Turn it on in Settings so ${peerName} can hear you.${kind === 'video' ? ' For video calls, allow the camera too.' : ''}`}
          </Text>
        </View>
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.primary}
            onPress={() => void Linking.openSettings()}
            accessibilityRole="button"
            accessibilityLabel="Open Settings"
          >
            <Text style={styles.primaryText}>Open Settings</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.notNow} onPress={onNotNow} accessibilityRole="button" accessibilityLabel="Not now">
            <Text style={styles.notNowText}>Not now</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    </View>
  );
};

const styles = StyleSheet.create({
  safe: { flex: 1, justifyContent: 'space-between', paddingHorizontal: 32, paddingBottom: 24 },
  top: { alignItems: 'center', paddingTop: 90 },
  icon: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' },
  title: { color: '#fff', fontSize: 26, fontWeight: '800', letterSpacing: -0.5, textAlign: 'center', marginTop: 24 },
  body: { color: 'rgba(255,255,255,0.85)', fontSize: 15.5, lineHeight: 23, textAlign: 'center', marginTop: 10 },
  actions: { gap: 10 },
  primary: { height: 52, borderRadius: 26, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  primaryText: { color: '#111', fontWeight: '700', fontSize: 16 },
  notNow: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  notNowText: { color: 'rgba(255,255,255,0.9)', fontSize: 15 },
});
export default CallPermissionView;
