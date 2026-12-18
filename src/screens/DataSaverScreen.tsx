import React, { useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useColors } from '../context/ThemeContext';
import { Group, NavHeader, Row, SectionLabel } from '../ui';
import { DataSaverSettings, FetchMode, getDataSaver, setDataSaver } from '../services/v2/interactive';

const LABEL: Record<FetchMode, string> = { always: 'Always', wifi: 'Wi-Fi only', ask: 'Ask first' };
const NEXT: Record<FetchMode, FetchMode> = { wifi: 'ask', ask: 'always', always: 'wifi' };
const KINDS: { key: 'photos' | 'videos' | 'voice' | 'files'; title: string }[] = [
  { key: 'photos', title: 'Photos' }, { key: 'videos', title: 'Videos' }, { key: 'voice', title: 'Voice notes' }, { key: 'files', title: 'Files' },
];

/**
 * Data saver: photos show blurred with their size, voice notes with duration, and you choose what to download.
 * Settings are stored on this phone; the thread reads shouldAutoDownload(kind, isWifi, getDataSaver()).
 * Size and type always stay visible. Tap a row to cycle Wi-Fi only, Ask first, Always.
 */
export default function DataSaverScreen({ navigation }: { navigation: any }) {
  const c = useColors();
  const [s, setS] = useState<DataSaverSettings>(getDataSaver);
  const update = (n: DataSaverSettings) => { setS(n); setDataSaver(n); };
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Data saver" onBack={() => navigation.goBack()} />
      <ScrollView>
        <View style={{ height: 16 }} />
        <Group>
          <Row first title="Data saver" subtitle="Show media blurred with its size. You choose what to download." toggle={{ value: s.enabled, onChange: v => update({ ...s, enabled: v }) }} />
        </Group>
        <SectionLabel>Download automatically</SectionLabel>
        <Group style={{ opacity: s.enabled ? 1 : 0.5 }}>
          {KINDS.map((k, i) => (
            <Row key={k.key} first={i === 0} title={k.title} value={LABEL[s[k.key]]} onPress={s.enabled ? () => update({ ...s, [k.key]: NEXT[s[k.key]] }) : undefined} />
          ))}
        </Group>
        <Text style={{ marginHorizontal: 30, marginTop: 12, color: c.textSecondary, fontSize: 13, lineHeight: 18 }}>
          Nothing is hidden: the size and type are always shown, and you can tap any item to download it.
        </Text>
      </ScrollView>
    </View>
  );
}
