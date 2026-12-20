import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Globe, Smartphone } from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import type { RootStackNavigatorParamList } from '../types/navigators';
import { useColors } from '../context/ThemeContext';
import ConfirmSheet from '../components/ConfirmSheet';
import { Footnote, RowAction } from '../components/settings/parts';
import { Group, NavHeader, Row, SectionLabel } from '../ui';
import {
  getThisDevice,
  listOtherDevices,
  signOutDevice,
  type DeviceSession,
} from '../services/v2/devices';

type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'Devices'>;

const DevicesScreen: React.FC<Props> = ({ navigation }) => {
  const colors = useColors();
  const [others, setOthers] = useState<DeviceSession[]>([]);
  const [pending, setPending] = useState<DeviceSession | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);
  const thisDevice = getThisDevice();

  const load = useCallback(async () => setOthers(await listOtherDevices()), []);
  useEffect(() => {
    void load();
  }, [load]);

  const confirm = async () => {
    const d = pending;
    setPending(null);
    if (!d) return;
    setBusyId(d.id);
    const ok = await signOutDevice(d.id);
    setBusyId(null);
    setFailed(!ok);
    if (ok) setOthers(prev => prev.filter(x => x.id !== d.id));
  };

  const ic = { size: 18, color: '#FFFFFF' };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title="Devices and sessions" onBack={() => navigation.goBack()} />
      <ScrollView showsVerticalScrollIndicator={false}>
        <SectionLabel>This phone</SectionLabel>
        <Group>
          <Row first iconBg="#1FB37A" icon={<Smartphone {...ic} />} title={prettyDeviceName(thisDevice.name)} subtitle="Active now" />
        </Group>

        {others.length > 0 ? (
          <>
            <SectionLabel>Other devices</SectionLabel>
            <Group>
              {others.map((d, i) => (
                <Row
                  key={d.id}
                  first={i === 0}
                  iconBg="#0A84FF"
                  icon={d.kind === 'web' ? <Globe {...ic} /> : <Smartphone {...ic} />}
                  title={prettyDeviceName(d.name)}
                  subtitle={[d.place, d.lastUsed].filter(Boolean).join(' · ')}
                  right={
                    <RowAction
                      label="Sign out"
                      accessibilityLabel={`Sign out ${prettyDeviceName(d.name)}`}
                      busy={busyId === d.id}
                      onPress={() => setPending(d)}
                    />
                  }
                />
              ))}
            </Group>
          </>
        ) : null}

        {failed ? <Footnote>Could not sign that device out. Please try again.</Footnote> : null}
        <Footnote>Don’t recognise a device? Sign it out, then change your Hopenity password.</Footnote>
        <View style={{ height: 40 }} />
      </ScrollView>

      <ConfirmSheet
        visible={!!pending}
        title={`Sign out ${pending ? prettyDeviceName(pending.name) : 'this device'}?`}
        message="It will be signed out of HopeChat. It needs approval from one of your devices to sign in again."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        destructive
        onConfirm={confirm}
        onCancel={() => setPending(null)}
      />
    </View>
  );
};

/** Older builds stored the raw HTTP user agent as the device name. */
function prettyDeviceName(name: string): string {
  return /^hopeChat\/[\d.]+ CFNetwork/i.test(name) ? 'HopeChat on iPhone' : name;
}

export default DevicesScreen;
