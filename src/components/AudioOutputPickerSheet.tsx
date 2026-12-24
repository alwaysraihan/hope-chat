import React from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Bluetooth, Cast, Check, Ear, Headphones, Volume2 } from 'lucide-react-native';
import { useT } from '../hooks/useT';
import type { AudioOutputDevice, AudioOutputKind } from '../hooks/useCallAudio';

type Props = {
  visible: boolean;
  outputs: AudioOutputDevice[];
  onSelect: (device: AudioOutputDevice) => void;
  onClose: () => void;
};

const ICONS: Record<AudioOutputKind, typeof Ear> = {
  earpiece: Ear,
  speaker: Volume2,
  wired: Headphones,
  bluetooth: Bluetooth,
  route_picker: Cast,
};

/** iOS action-sheet style list of the call's audio outputs. */
export const AudioOutputPickerSheet: React.FC<Props> = ({ visible, outputs, onSelect, onClose }) => {
  const insets = useSafeAreaInsets();
  const t = useT();
  // A Bluetooth device keeps its own name ("AirPods Pro").
  const labelOf = (d: AudioOutputDevice) =>
    d.id === 'bluetooth' && d.label !== 'Bluetooth'
      ? d.label
      : {
          earpiece: t.audio_earpiece,
          speaker: t.audio_speaker,
          wired: t.audio_headphones,
          bluetooth: t.audio_bluetooth,
          route_picker: t.audio_route_picker,
        }[d.id];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.root}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel={t.audio_close} />
        <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          <View style={styles.group}>
            {outputs.map((item, index) => {
              const Icon = ICONS[item.id];
              return (
                <Pressable
                  key={item.id}
                  onPress={() => onSelect(item)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: item.isActive }}
                  accessibilityLabel={labelOf(item)}
                  style={({ pressed }) => [styles.row, index > 0 && styles.divider, pressed && styles.pressed]}
                >
                  <Icon size={22} color="#FFFFFF" />
                  <Text style={styles.label} numberOfLines={1}>
                    {labelOf(item)}
                  </Text>
                  {item.isActive ? <Check size={20} color="#FF4E8C" /> : null}
                </Pressable>
              );
            })}
          </View>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={({ pressed }) => [styles.group, styles.cancel, pressed && styles.pressed]}
          >
            <Text style={styles.cancelText}>{t.audio_cancel}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
};

// Call screens are dark in both themes, so the sheet is too.
const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { paddingHorizontal: 10, gap: 8 },
  group: { borderRadius: 14, backgroundColor: '#242428', overflow: 'hidden' },
  row: { height: 52, flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 16 },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: 'rgba(255,255,255,0.18)' },
  pressed: { backgroundColor: 'rgba(255,255,255,0.1)' },
  label: { flex: 1, color: '#FFFFFF', fontSize: 17 },
  cancel: { height: 52, alignItems: 'center', justifyContent: 'center' },
  cancelText: { color: '#FFFFFF', fontSize: 17, fontWeight: '600' },
});

export default AudioOutputPickerSheet;
