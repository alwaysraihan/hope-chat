import React, { useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Bell, FolderLock, KeyRound, Lock, ScanFace } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, Group, NavHeader, Row, type } from '../ui';
import { Toast } from '../components/Toast';
import { PasscodeDots, PasscodeKeypad, buzzWrong, nextFrame } from '../components/privacy/PasscodeKeypad';
import { useBiometrics } from '../components/privacy/useBiometrics';
import { BottomBar, ErrorLine, Heading, Hero, Note, PointRow, Segments, StepBar, TextLink } from '../components/privacy/parts';
import {
  BIOMETRIC_UNAVAILABLE_TEXT, CAMERA_FACE_TEXT, enableBiometric, NOTIFICATION_PENDING_TEXT, NOTIFICATION_REWRITE_READY, getChatLock, isValidPasscode, isWeakPasscode, setChatLockAsync,
} from '../services/v2/chatLock';

type Props = { navigation: any; route: { params: { chatId: string; chatName: string; mode?: 'new' | 'change' } } };
type Stage = 'choose' | 'confirm' | 'options' | 'done';

/**
 * Route 'ChatLockSetup': choose, confirm (with mismatch), Face ID + recovery, done.
 * mode 'change' is reached from ChatUnlock(purpose 'change') after the old passcode was checked.
 */
export default function ChatLockSetupScreen({ navigation, route }: Props) {
  const c = useColors();
  const { chatId, chatName, mode = 'new' } = route.params;
  const [stage, setStage] = useState<Stage>('choose');
  const [len, setLen] = useState(4);
  const [first, setFirst] = useState('');
  const [value, setValue] = useState('');
  const [mismatch, setMismatch] = useState(0);
  const bio = useBiometrics();
  const [wantBio, setWantBio] = useState(false);
  const [matched, setMatched] = useState(false);
  const [wrongNow, setWrongNow] = useState(false);
  const [saving, setSaving] = useState(false);
  // Blocks the keypad during the short success or shake animation.
  const busy = useRef(false);

  const add = (d: string) => {
    if (busy.current || value.length >= len) return;
    const v = value + d;
    setValue(v);
    if (stage === 'confirm' && v.length === len) {
      busy.current = true;
      if (v === first) {
        setMismatch(0);
        setMatched(true);
        setTimeout(() => {
          busy.current = false;
          setMatched(false);
          setStage('options');
        }, 260);
      } else {
        buzzWrong();
        setMismatch(m => m + 1);
        setWrongNow(true);
        setTimeout(() => {
          busy.current = false;
          setWrongNow(false);
          setValue('');
        }, 420);
      }
    }
  };
  const del = () => {
    if (!busy.current) setValue(v => v.slice(0, -1));
  };
  const startOver = () => {
    setFirst('');
    setValue('');
    setMismatch(0);
    setStage('choose');
  };
  const finish = async () => {
    if (saving) return;
    setSaving(true);
    const prev = getChatLock(chatId) ?? undefined;
    let biometric = false;
    if (wantBio && bio.available) {
      biometric = await enableBiometric(chatId);
      if (!biometric) Toast.info("Couldn't turn on " + bio.label + '. The passcode still works.');
    } else if (prev?.biometric && bio.available) biometric = true; // changing the passcode keeps the shortcut
    await nextFrame(); // show the spinner before the hashing starts
    await setChatLockAsync(chatId, first, { ...prev, biometric });
    setSaving(false);
    if (mode === 'change') {
      Toast.success('Passcode changed');
      navigation.goBack();
    } else setStage('done');
  };

  if (stage === 'done') {
    const bioOn = !!getChatLock(chatId)?.biometric;
    return (
      <View style={{ flex: 1, backgroundColor: c.cardBg }}>
        <NavHeader background={c.cardBg} />
        <ScrollView>
          <Hero size="lg" icon={<Lock size={46} color={c.primaryStrong} />} title={`${chatName} is locked`} body={bioOn ? `Opens with your passcode or ${bio.label}.` : 'Opens with your passcode.'} />
          <View style={{ height: 8 }} />
          <PointRow bg="#3A3A44" icon={<Lock size={20} color="#fff" />} title="In your chat list" body="A lock and no preview. It stays in the list, so it never looks like it vanished." />
          <PointRow bg="#0A84FF" icon={<Bell size={20} color="#fff" />} title="In notifications" body={NOTIFICATION_REWRITE_READY ? '“New message”. No name, no words. Calls still show who is calling.' : NOTIFICATION_PENDING_TEXT} />
          <PointRow bg="#7C5CFF" icon={<FolderLock size={20} color="#fff" />} title="On your other devices" body="The same chat locks with the same passcode once you’re online. It’s also listed in Menu, under Locked chats." />
        </ScrollView>
        <BottomBar>
          <Button title="Done" onPress={() => navigation.goBack()} />
          <Button title="Preview a notification" variant="secondary" onPress={() => navigation.navigate('ChatLockNotifications', { chatName })} />
        </BottomBar>
      </View>
    );
  }

  const stepNo = stage === 'choose' ? 1 : stage === 'confirm' ? 2 : 3;
  const label = stage === 'choose' ? 'Choose a passcode' : stage === 'confirm' ? 'Confirm passcode' : 'Face ID and recovery';
  return (
    <View style={{ flex: 1, backgroundColor: stage === 'options' ? c.background : c.cardBg }}>
      <NavHeader background={stage === 'options' ? c.background : c.cardBg} title={mode === 'change' ? 'Change passcode' : 'Chat lock'} onBack={() => (stage === 'choose' ? navigation.goBack() : startOver())} />
      <StepBar step={stepNo} total={3} label={label} />
      {stage === 'options' ? (
        <ScrollView>
          <Hero icon={<ScanFace size={38} color={c.primaryStrong} />} tint={c.cardBg} title="Open it faster?" body="Use Face ID or fingerprint instead of typing. The passcode still works any time." />
          <Group>
            <Row first icon={<ScanFace size={18} color="#fff" />} iconBg="#0A84FF" title={`Use ${bio.label}`} subtitle={bio.available ? (bio.camera ? CAMERA_FACE_TEXT : 'Opens the chat without typing. The passcode always works.') : bio.ready ? BIOMETRIC_UNAVAILABLE_TEXT : undefined} toggle={{ value: wantBio && bio.available, onChange: setWantBio, disabled: !bio.available }} />
          </Group>
          <View style={{ height: 14 }} />
          <Note grouped icon={<KeyRound size={20} color={c.textPrimary} />} title="If you forget the passcode">{"Reset it with your HopeChat account password. Your messages stay exactly where they are. This is a screen lock, not extra encryption."}</Note>
        </ScrollView>
      ) : (
        <View style={{ flex: 1 }}>
          <Heading
            title={stage === 'choose' ? `Choose a passcode for ${chatName}` : 'Enter it once more'}
            body={stage === 'choose' ? '4 to 6 digits. Only for this chat. Not your phone passcode or account password.' : 'Same digits, so we know you typed what you meant.'}
          />
          <View style={{ height: stage === 'choose' ? 12 : 26 }} />
          {stage === 'choose' ? (
            <View style={{ marginBottom: 18 }}>
              <Segments value={String(len)} onChange={v => { setLen(Number(v)); setValue(''); }} options={[4, 5, 6].map(n => ({ value: String(n), label: `${n} digits` }))} />
            </View>
          ) : null}
          <PasscodeDots slots={len} filled={value.length} state={matched ? 'success' : 'idle'} error={wrongNow} shakeKey={mismatch} />
          <View style={{ minHeight: 40, justifyContent: 'center' }}>
            {mismatch > 0 ? <ErrorLine>{"Those didn't match. Try again."}</ErrorLine> : stage === 'choose' && value.length === len && isWeakPasscode(value) ? <Text style={[type.caption, { color: c.warning, textAlign: 'center' }]}>That one is easy to guess. You can still use it.</Text> : stage === 'choose' ? <Text style={[type.caption, { color: c.textSecondary, textAlign: 'center' }]}>Avoid 1234 or a birth year.</Text> : null}
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <PasscodeKeypad onDigit={add} onDelete={del} />
          </View>
        </View>
      )}
      <BottomBar>
        {stage === 'choose' ? <Button title="Continue" disabled={!isValidPasscode(value) || value.length !== len} onPress={() => { setFirst(value); setValue(''); setStage('confirm'); }} /> : null}
        {stage === 'confirm' ? <TextLink label="Start over with a new passcode" underline onPress={startOver} /> : null}
        {stage === 'options' ? <Button title={mode === 'change' ? 'Save new passcode' : 'Lock chat'} loading={saving} onPress={finish} /> : null}
      </BottomBar>
    </View>
  );
}
