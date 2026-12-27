import React from 'react';
import { View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MyCode } from '../components/qr/MyCode';
import { Scanner } from '../components/qr/Scanner';
import { useColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { qrCopy } from '../i18n/qrCopy';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { NavHeader } from '../ui';

/** My code to share, or the full-screen scanner for someone else's. Personal account only. */
const QrCodeScreen: React.FC<NativeStackScreenProps<RootStackNavigatorParamList, 'QrCode'>> = ({ navigation, route }) => {
  const c = useColors();
  const t = qrCopy(useLanguage().lang);
  // One takes the other's place, so Back always leaves.
  if (route.params?.scan) return <Scanner t={t} onMyCode={() => navigation.replace('QrCode')} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title={t.myCode} onBack={() => navigation.goBack()} />
      <MyCode t={t} onScan={() => navigation.replace('QrCode', { scan: true })} />
    </View>
  );
};
export default QrCodeScreen;
