import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Group, Row, SectionLabel } from '../ui';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useColors } from '../hooks/useColors';
import BackHeader from '../components/BackHeader';
import { getMessageOpenTo, setMessageOpenTo, type MessageOpenTo } from '../services/chatPrefs';
import { patchUserSettings } from '../services/userSettingsService';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';

const OPTIONS: { value: MessageOpenTo; label: string; sub: string }[] = [
  { value: 'everyone', label: 'Everyone', sub: 'Anyone on HopeChat can send you messages.' },
  { value: 'contacts', label: 'My contacts only', sub: 'Only people whose chats you have accepted can message you.' },
];

const MessagePermissionsScreen = ({ navigation }: { navigation: any }) => {
  const colorss = useColors();
  const token = useAppSelector(selectAuthToken);
  const [selected, setSelected] = useState<MessageOpenTo>(() => getMessageOpenTo());

  const styles = useMemo(() => StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colorss.background },
    hint: { color: colorss.textSecondary, fontSize: 13, lineHeight: 18, marginHorizontal: 30, marginTop: 12 },
    radio: {
      width: 22, height: 22, borderRadius: 11, borderWidth: 2,
      borderColor: colorss.textTertiary, justifyContent: 'center', alignItems: 'center',
    },
    radioSelected: { borderColor: colorss.primary },
    radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colorss.primary },
  }), [colorss]);

  const handleSelect = (value: MessageOpenTo) => {
    setSelected(value);
    setMessageOpenTo(value);
    if (token) patchUserSettings({ messageOpenTo: value }, token);
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <BackHeader title="Message Permissions" navigation={navigation} />
      <SectionLabel>Who can send you messages?</SectionLabel>
      <Group>
        {OPTIONS.map((opt, i) => (
          <Row
            key={opt.value}
            first={i === 0}
            title={opt.label}
            subtitle={opt.sub}
            onPress={() => handleSelect(opt.value)}
            chevron={false}
            right={
              <View style={[styles.radio, selected === opt.value && styles.radioSelected]}>
                {selected === opt.value && <View style={styles.radioDot} />}
              </View>
            }
          />
        ))}
      </Group>
      <Text style={styles.hint}>
        Changing this setting affects who can start a new conversation with you. Existing accepted chats are not affected.
      </Text>
    </SafeAreaView>
  );
};

export default MessagePermissionsScreen;
