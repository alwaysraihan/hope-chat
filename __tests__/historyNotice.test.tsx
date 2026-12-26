import React from 'react';
import renderer, { act } from 'react-test-renderer';

let mockState: string | null = null;
const mockSaved = new Map<string, string>();
const mockGo = jest.fn();
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: (k: string) => mockSaved.get(k), set: (k: string, v: string) => mockSaved.set(k, v) }) }));
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ navigate: mockGo }) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => 'Icon' }));
jest.mock('react-native-linear-gradient', () => 'LinearGradient');
jest.mock('../src/ui/motion', () => ({ Press: 'Press' }));
jest.mock('../src/context/ThemeContext', () => ({ useColors: () => ({}) }));
jest.mock('../src/context/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en' }) }));
jest.mock('../src/services/e2ee/archive', () => ({ historyState: () => mockState, onHistoryState: () => () => {} }));

import HistoryNotice from '../src/components/HistoryNotice';

const show = (state: string | null, inChat = false) => {
  mockState = state;
  let tree: renderer.ReactTestRenderer;
  act(() => { tree = renderer.create(<HistoryNotice inChat={inChat} />); });
  return tree!;
};
const text = (t: renderer.ReactTestRenderer) => JSON.stringify(t.toJSON());
const close = (t: renderer.ReactTestRenderer) => t.root.findAll(n => n.props.accessibilityLabel === 'Close' && !!n.props.onPress)[0];

beforeEach(() => mockSaved.clear());

it('asks for a backup code until there is one, without a way to close it', () => {
  expect(text(show('unset'))).toContain('Set up your backup code');
  expect(close(show('unset'))).toBeUndefined();
  expect(text(show('device'))).toContain('Needed to open chats on other phones');
  expect(show('on').toJSON()).toBeNull();
  expect(show(null).toJSON()).toBeNull();
});

it('offers the earlier messages on a new phone, and stays closed once closed', () => {
  const t = show('locked');
  expect(text(t)).toContain('See your earlier messages');
  act(() => close(t)!.props.onPress());
  expect(t.toJSON()).toBeNull();
  expect(show('locked').toJSON()).toBeNull();
});

it('still offers them inside a chat, where closing is only for now', () => {
  mockSaved.set('closed', 'locked');
  const t = show('locked', true);
  expect(text(t)).toContain('See your earlier messages');
  act(() => close(t)!.props.onPress());
  expect(t.toJSON()).toBeNull();
  expect(show('locked', true).toJSON()).not.toBeNull();
  expect(show('unset', true).toJSON()).toBeNull();
});
