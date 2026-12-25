/** Prototype shsaway. Route `ShopAwayHours`. Sample only: the server does not send away messages yet. */
import React, { useState } from 'react';
import { Switch, Text, TextInput, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, Row, SectionLabel, type } from '../ui';
import { Toast } from '../components/Toast';

export default function ShopAwayHoursScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const [on, setOn] = useState(true);
  const [text, setText] = useState('Dhonnobad! Amra ekhon off. Shokal 10 ta theke raat 8 ta reply dibo.');
  const [week, setWeek] = useState(true);
  const [fri, setFri] = useState(false);
  const [show, setShow] = useState(true);
  const sw = (v: boolean, f: (b: boolean) => void, label: string) => <Switch value={v} onValueChange={f} accessibilityLabel={label} trackColor={{ true: c.success, false: c.switchOff }} />;
  return (
    <View style={{ flex: 1, backgroundColor: c.surface }}>
      <NavHeader title="Away Message and Hours" onBack={() => nav.goBack()} />
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
        <Group><Row first title="Send Away Message" subtitle="Replies when you are outside your hours" right={sw(on, setOn, 'Send away message')} /></Group>
        {on ? (
          <>
            <SectionLabel>Message</SectionLabel>
            <TextInput value={text} onChangeText={setText} multiline maxLength={300} accessibilityLabel="Away message" style={{ marginHorizontal: 14, minHeight: 90, borderRadius: 16, padding: 14, backgroundColor: c.cardBg, color: c.textPrimary, fontSize: 15, textAlignVertical: 'top' }} />
            <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 28, marginTop: 6 }]}>Sent once per customer, then not again for 24 hours.</Text>
          </>
        ) : null}
        <SectionLabel>Business Hours, Dhaka Time</SectionLabel>
        <Group>
          <Row first title="Saturday to Thursday" subtitle={week ? '10:00 AM to 8:00 PM' : 'Closed'} right={sw(week, setWeek, 'Open Saturday to Thursday')} />
          <Row title="Friday" subtitle={fri ? '10:00 AM to 8:00 PM' : 'Closed'} right={sw(fri, setFri, 'Open Friday')} />
          <Row title="Show Hours on Shop Page" subtitle="Customers see when you reply" right={sw(show, setShow, 'Show hours on shop page')} />
        </Group>
        {on && text.trim() ? (
          <>
            <SectionLabel>Customers See</SectionLabel>
            <View style={{ alignSelf: 'flex-start', marginHorizontal: 28, maxWidth: 280, padding: 12, borderRadius: 18, backgroundColor: c.surface2 }}><Text style={{ color: c.textPrimary, fontSize: 15 }}>{text.trim()}</Text></View>
          </>
        ) : null}
        <Button title="Save" disabled={on && !text.trim()} style={{ margin: 16 }} onPress={() => { Toast.info('Sample only. Away messages need the server.'); nav.goBack(); }} />
      </KeyboardAwareScrollView>
    </View>
  );
}
