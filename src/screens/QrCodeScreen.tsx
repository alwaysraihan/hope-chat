import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MyCode } from '../components/qr/MyCode';
import { Scanner } from '../components/qr/Scanner';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { qrCopy } from '../i18n/qrCopy';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { NavHeader } from '../ui';
import { Segments } from '../ui/motion';

/** My code to share, and the scanner for someone else's. Personal account only. */
const QrCodeScreen: React.FC<NativeStackScreenProps<RootStackNavigatorParamList, 'QrCode'>> = ({ navigation, route }) => {
  const c = useColors();
  const t = qrCopy(useLanguage().lang);
  const [tab, setTab] = useState<'mine' | 'scan'>(route.params?.scan ? 'scan' : 'mine');
  return (
    <View style={[s.page, { backgroundColor: c.background }]}>
      <NavHeader title={t.title} onBack={() => navigation.goBack()} />
      <Segments items={[{ key: 'mine', label: t.mine }, { key: 'scan', label: t.scan }]} value={tab} onChange={setTab} />
      {tab === 'mine' ? <MyCode t={t} /> : <Scanner t={t} />}
    </View>
  );
};
export default QrCodeScreen;

const s = StyleSheet.create({ page: { flex: 1 } });
