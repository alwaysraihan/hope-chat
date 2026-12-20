import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { FileText, Image as ImageIcon, Mic } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackNavigatorParamList } from '../types/navigators';
import { useColors } from '../context/ThemeContext';
import ConfirmSheet from '../components/ConfirmSheet';
import { Footnote, RowAction } from '../components/settings/parts';
import { Group, NavHeader, Row, type } from '../ui';
import {
  clearStorageCategory,
  formatBytes,
  getStorageUsage,
  type StorageCategory,
  type StorageKey,
} from '../services/v2/storage';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Storage'>;

const META: Record<StorageKey, { title: string; bg: string; Icon: typeof ImageIcon }> = {
  media: { title: 'Photos and videos', bg: '#FF9F0A', Icon: ImageIcon },
  files: { title: 'Files', bg: '#0A84FF', Icon: FileText },
  voice: { title: 'Voice messages', bg: '#7C5CFF', Icon: Mic },
};

const StorageScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const [cats, setCats] = useState<StorageCategory[] | null>(null);
  const [pending, setPending] = useState<StorageKey | null>(null);
  const [busy, setBusy] = useState<StorageKey | null>(null);

  const load = useCallback(async () => setCats(await getStorageUsage()), []);
  useEffect(() => {
    void load();
  }, [load]);

  const confirm = async () => {
    const key = pending;
    setPending(null);
    if (!key) return;
    setBusy(key);
    await clearStorageCategory(key);
    await load();
    setBusy(null);
  };

  const total = (cats ?? []).reduce((n, c) => n + c.bytes, 0);
  const ic = { size: 18, color: '#FFFFFF' };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title="Data and storage" onBack={() => navigation.goBack()} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <Text
          accessibilityLabel={cats ? `${formatBytes(total)} used on this phone` : 'Calculating'}
          style={[type.largeTitle, { fontSize: 34, textAlign: 'center', color: colors.textPrimary, paddingTop: 12, paddingBottom: 2 }]}
        >
          {cats ? formatBytes(total) : '…'}
        </Text>
        <Text style={{ textAlign: 'center', fontSize: 13, color: colors.textSecondary, paddingBottom: 14 }}>
          Used on this phone
        </Text>
        <Group>
          {(cats ?? []).map((c, i) => {
            const m = META[c.key];
            return (
              <Row
                key={c.key}
                first={i === 0}
                iconBg={m.bg}
                icon={<m.Icon {...ic} />}
                title={m.title}
                value={formatBytes(c.bytes)}
                right={
                  c.bytes > 0 ? (
                    <RowAction
                      label="Clear"
                      accessibilityLabel={`Clear ${m.title}, ${formatBytes(c.bytes)}`}
                      busy={busy === c.key}
                      onPress={() => setPending(c.key)}
                    />
                  ) : undefined
                }
              />
            );
          })}
        </Group>
        <Footnote>Clearing only removes the copy on this phone. Photos and files stay in their chats.</Footnote>
        <View style={{ height: 40 }} />
      </ScrollView>

      <ConfirmSheet
        visible={!!pending}
        title={pending ? `Clear ${META[pending].title}?` : ''}
        message="This only removes the copy on this phone. You can download them again from the chat."
        confirmLabel="Clear"
        cancelLabel="Cancel"
        destructive
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </View>
  );
};

export default StorageScreen;
