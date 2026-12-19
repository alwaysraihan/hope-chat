import React, { useState } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Eye, EyeOff, Info, Search, Settings, TriangleAlert, Vibrate } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { Button, NavHeader, type } from '../ui';
import { shakeAvailable } from '../services/v2/chatLock';
import { Toast } from '../components/Toast';
import { BottomBar, Heading, Hero, Note, PointRow, StepBar, TextLink } from '../components/privacy/parts';
import { PressableIcon } from '../components/privacy/PressableIcon';
import { useShake } from '../components/privacy/useShakeToReveal';
import {
  SECRET_MIN, getHiddenSettings, hasSecretCode, hideChat, setSecretCode, unhideChat,
} from '../services/v2/chatLock';

type Props = { navigation: any; route: { params: { chatId?: string; chatName?: string; mode?: 'hide' | 'code' | 'practice' } } };
type Stage = 'explain' | 'code' | 'teach' | 'try' | 'done';

/** Route 'HiddenChatsIntro': explainer, secret code, learn and practise the gesture, hidden. mode 'code' = change the code only. */
export default function HiddenChatsIntroScreen({ navigation, route }: Props) {
  const c = useColors();
  const { chatId, chatName = 'this chat', mode = 'hide' } = route.params;
  const [stage, setStage] = useState<Stage>(mode === 'code' ? 'code' : mode === 'practice' ? 'try' : 'explain');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [practised, setPracticed] = useState(false);
  useShake(() => setPracticed(true), stage === 'try', getHiddenSettings().sensitivity);
  const codeOk = code.trim().length >= SECRET_MIN;
  const after = () => setStage('teach');
  const hideNow = () => {
    if (chatId) hideChat(chatId);
    setStage('done');
  };
  const steps = mode === 'code' ? 1 : 2;
  const header = (
    <NavHeader background={c.cardBg} title={stage === 'try' ? 'Try the shake' : 'Hidden chats'} onBack={() => (stage === 'done' ? navigation.goBack() : navigation.goBack())} />
  );

  if (stage === 'done') {
    const secs = getHiddenSettings().autoHideSec;
    return (
      <View style={{ flex: 1, backgroundColor: c.cardBg }}>
        <NavHeader background={c.cardBg} />
        <ScrollView>
          <Hero size="lg" icon={<EyeOff size={46} color={c.primaryStrong} />} title={`${chatName} is hidden`} />
          {shakeAvailable() ? <PointRow bg="#7C5CFF" icon={<Vibrate size={20} color="#fff" />} title="Shake on Chats" body={secs > 0 ? `Hidden chats drop down for ${secs} seconds.` : 'Hidden chats drop down until you leave.'} /> : null}
          <PointRow bg="#0A84FF" icon={<Search size={20} color="#fff" />} title="Or type your secret code" body="In the search bar on Chats." />
          <PointRow bg="#3A3A44" icon={<Settings size={20} color="#fff" />} title="Or open settings" body="Settings, Hidden chats, Open hidden chats now." />
        </ScrollView>
        <BottomBar>
          <Button title="Done" onPress={() => navigation.goBack()} />
          <Button title={`Undo: unhide ${chatName}`} variant="secondary" onPress={() => { if (chatId) unhideChat(chatId); Toast.info(`${chatName} is back in your list`); navigation.goBack(); }} />
        </BottomBar>
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.cardBg }}>
      {header}
      {stage === 'explain' ? (
        <>
          <ScrollView>
            <PointRow bg="#3A3A44" icon={<EyeOff size={20} color="#fff" />} title="Leaves your list and search" body="Also no badge count. Notifications for hidden chats need an app update that is not in this build yet." />
            <PointRow bg="#7C5CFF" icon={shakeAvailable() ? <Vibrate size={20} color="#fff" /> : <Search size={20} color="#fff" />} title={shakeAvailable() ? 'Shake to bring it back' : 'Get it back with your secret code'} body={shakeAvailable() ? 'Shake your phone on Chats, or type your secret code in search.' : 'Type the code in the search bar on Chats, or open Settings, Hidden chats.'} />
            <PointRow bg="#0F8A5F" icon={<Info size={20} color="#fff" />} title="Nothing is deleted or blocked" body={`${chatName} isn't told. Calls and messages still arrive.`} />
            <PointRow bg="#B45309" icon={<TriangleAlert size={20} color="#fff" />} title="It's a screen lock, not extra encryption" body="It hides the chat from anyone looking at your screen. It doesn't protect an unlocked phone." />
          </ScrollView>
          <BottomBar>
            <Button title="Continue" onPress={() => (hasSecretCode() ? after() : setStage('code'))} />
            <Button title="Not now" variant="secondary" onPress={() => navigation.goBack()} />
          </BottomBar>
        </>
      ) : null}
      {stage === 'code' ? (
        <>
          <StepBar step={1} total={steps} label="Secret code" />
          <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled">
            <Heading title="Choose a secret code" body="Type it in the search bar to open your hidden chats without shaking." />
            <View style={{ height: 16 }} />
            <Text style={{ fontSize: 13, color: c.textSecondary, paddingHorizontal: 20, marginBottom: 6 }}>Secret code (4 or more characters)</Text>
            <View style={{ marginHorizontal: 20, justifyContent: 'center' }}>
              <TextInput value={code} onChangeText={setCode} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Secret code, 4 or more characters" style={{ height: 52, borderRadius: 12, backgroundColor: c.surface, paddingHorizontal: 14, paddingRight: 52, color: c.textPrimary, fontSize: 16 }} />
              <PressableIcon label={show ? 'Hide code' : 'Show code'} onPress={() => setShow(s => !s)} icon={show ? <EyeOff size={20} color={c.textSecondary} /> : <Eye size={20} color={c.textSecondary} />} />
            </View>
            <View style={{ height: 12 }} />
            <Note icon={<Info size={20} color={c.textPrimary} />}>Pick something you'll remember but others won't guess. If you forget it, reset it with your HopeChat password. Your hidden chats come back to your list.</Note>
          </KeyboardAwareScrollView>
          <BottomBar>
            <Button title={mode === 'code' ? 'Save code' : 'Continue'} disabled={!codeOk} onPress={() => { setSecretCode(code.trim()); if (mode === 'code') { Toast.success('Secret code changed'); navigation.goBack(); } else after(); }} />
          </BottomBar>
        </>
      ) : null}
      {stage === 'teach' ? (
        <>
          <StepBar step={2} total={2} label="Learn the gesture" />
          <ScrollView>
            <View style={{ height: 10 }} />
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 150, height: 170, borderRadius: 40, backgroundColor: c.primaryTint, alignItems: 'center', justifyContent: 'center' }}>
                <Vibrate size={84} color={c.primaryStrong} />
              </View>
            </View>
            <View style={{ height: 14 }} />
            <Heading title="Shake to peek" body="Your hidden chats slide in for a moment, then hide again." />
            <View style={{ height: 8 }} />
            {['Open Chats', 'Give the phone a firm shake, side to side', 'Hidden chats drop down. Shake again, or wait, to hide them'].map((t, i) => (
              <View key={t} style={{ flexDirection: 'row', gap: 14, alignItems: 'center', paddingHorizontal: 24, paddingVertical: 8 }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontWeight: '700', color: c.textPrimary }}>{i + 1}</Text>
                </View>
                <Text style={{ flex: 1, fontSize: 15.5, lineHeight: 22, color: c.textPrimary }}>{t}</Text>
              </View>
            ))}
          </ScrollView>
          <BottomBar>
            <Button title="Try it now" onPress={() => setStage('try')} />
            <Button title="Use my secret code instead" variant="secondary" onPress={hideNow} />
          </BottomBar>
        </>
      ) : null}
      {stage === 'try' ? (
        <>
          <View style={{ flex: 1, alignItems: 'center', paddingTop: 30 }}>
            <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: c.primaryTint, alignItems: 'center', justifyContent: 'center' }}>
              <Vibrate size={72} color={c.primaryStrong} />
            </View>
            <View style={{ height: 18 }} />
            <Heading title="Shake your phone now" body="Nothing is hidden yet. This is just practice." />
            <View style={{ alignSelf: 'stretch', paddingHorizontal: 40, marginTop: 20 }}>
              <View accessible accessibilityRole="progressbar" accessibilityLabel="Shake strength" accessibilityValue={{ min: 0, max: 100, now: practised ? 100 : 0 }} style={{ height: 6, borderRadius: 3, backgroundColor: c.surface2, overflow: 'hidden' }}>
                <View style={{ height: 6, borderRadius: 3, width: practised ? '100%' : '0%', backgroundColor: c.primaryStrong }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
                <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Too light</Text>
                <Text style={{ fontSize: 12.5, color: c.textSecondary }}>Shake detected here</Text>
              </View>
            </View>
            {practised ? (
              <View accessibilityRole="alert" style={{ flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 20, paddingHorizontal: 20, minHeight: 44, borderRadius: 22, backgroundColor: c.textPrimary }}>
                <Vibrate size={20} color={c.background} />
                <Text style={{ color: c.background, fontWeight: '700' }}>Shake detected</Text>
              </View>
            ) : null}
          </View>
          <BottomBar>
            {chatId ? <Button title={`Hide ${chatName}`} onPress={hideNow} /> : null}
            <Button title="I can't shake: tap instead" variant="secondary" onPress={() => setPracticed(true)} />
            <TextLink label="Change sensitivity" onPress={() => navigation.navigate('HiddenChatsSettings')} />
          </BottomBar>
        </>
      ) : null}
    </View>
  );
}
