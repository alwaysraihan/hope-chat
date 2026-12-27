import React, { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Choice } from '../components/group/Choice';
import { Toast } from '../components/Toast';
import { useColors } from '../context/ThemeContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { fetchPrivacyToggles, patchPrivacyToggles, type GroupAdds } from '../services/userSettingsService';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { Button, EmptyState, NavHeader, SectionLabel, type } from '../ui';

const OPTIONS: { id: GroupAdds; title: string; sub: string }[] = [
  { id: 'FRIENDS', title: 'Friends', sub: 'Friends can add you to a group right away' },
  { id: 'ASK', title: 'Ask Me First', sub: 'You get an invite and join only if you accept' },
];

/** Who can add me to groups. The server enforces it, whatever app version the other person has. */
const GroupAddsScreen: React.FC<NativeStackScreenProps<RootStackNavigatorParamList, 'GroupAdds'>> = ({ navigation }) => {
  const c = useColors();
  const token = useAppSelector(selectAuthToken) ?? '';
  const [value, setValue] = useState<GroupAdds | null>(null);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    let live = true;
    setFailed(false);
    void fetchPrivacyToggles(token).then(v => {
      if (!live) return;
      if (v?.groupAdds) setValue(v.groupAdds);
      else setFailed(true);
    });
    return () => { live = false; };
  }, [token, tries]);

  const change = async (next: GroupAdds) => {
    if (!value || next === value) return;
    setValue(next);
    if (await patchPrivacyToggles(token, { groupAdds: next })) return;
    setValue(value);
    Toast.error('Could not save. Try again.');
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Groups" onBack={() => navigation.goBack()} />
      {value ? (
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <SectionLabel>Who Can Add Me to Groups</SectionLabel>
          <Choice options={OPTIONS} value={value} onChange={v => void change(v)} />
          <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 8 }]}>
            {value === 'ASK'
              ? 'Invites wait in Requests. Until you accept, the group can’t send you messages or call you. You can still join any group by its link.'
              : 'People who aren’t your friends can’t add you. They can only send you a group link.'}
          </Text>
        </ScrollView>
      ) : failed ? (
        <EmptyState title="Couldn’t load this setting" body="Check your connection and try again." action={<Button variant="secondary" title="Try again" onPress={() => setTries(n => n + 1)} />} />
      ) : (
        <View style={{ paddingVertical: 48 }}><ActivityIndicator color={c.primary} /></View>
      )}
    </View>
  );
};

export default GroupAddsScreen;
