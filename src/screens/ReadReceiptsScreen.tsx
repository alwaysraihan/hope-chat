import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, StyleSheet, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import BackHeader from '../components/BackHeader';
import { RootStackNavigatorParamList } from '../types/navigators';
import { getReadReceipts, setReadReceipts } from '../services/chatPrefs';
import { fetchPrivacyToggles, patchPrivacyToggles } from '../services/userSettingsService';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'ReadReceipts'>;

const ReadReceiptsScreen: React.FC<Props> = ({ navigation }) => {
  const colorss = useColors();
  const token = useAppSelector(selectAuthToken);
  const [enabled, setEnabled] = useState(() => getReadReceipts());

  // The account's value wins over this phone's copy.
  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    void fetchPrivacyToggles(token).then(v => {
      if (cancelled || !v) return;
      setEnabled(v.readReceipts);
      setReadReceipts(v.readReceipts);
    });
    return () => {
      cancelled = true;
    };
  }, [token]);

  const styles = useMemo(() => StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: colorss.background },
    content: { padding: 20 },
    row: {
      flexDirection: 'row', alignItems: 'center',
      justifyContent: 'space-between', marginBottom: 14, paddingVertical: 4,
    },
    label: { color: colorss.textPrimary, fontSize: 16, fontWeight: '500' },
    desc: { color: colorss.textSecondary, fontSize: 13, lineHeight: 20 },
  }), [colorss]);

  const handleToggle = (value: boolean) => {
    setEnabled(value);
    setReadReceipts(value);
    if (!token) return;
    void patchPrivacyToggles(token, { readReceipts: value }).then(ok => {
      if (ok) return;
      setEnabled(!value);
      setReadReceipts(!value);
    });
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <BackHeader title="Read receipts" navigation={navigation} />
      <View style={styles.content}>
        <View style={styles.row}>
          <Text style={styles.label}>Show read receipts</Text>
          <Switch
            value={enabled}
            onValueChange={handleToggle}
            trackColor={{ false: colorss.switchOff, true: colorss.success }}
            thumbColor={colorss.white}
            ios_backgroundColor={colorss.border}
          />
        </View>
        <Text style={styles.desc}>
          {enabled
            ? 'Read receipts are on. People can see when you have read their messages, and you can see when they have read yours.'
            : 'Read receipts are off. People in your direct chats will not see when you read their messages, and you will not see when they read yours.'}
        </Text>
      </View>
    </SafeAreaView>
  );
};

export default ReadReceiptsScreen;
