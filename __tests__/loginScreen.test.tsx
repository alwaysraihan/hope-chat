/** The login screen says exactly what is missing or wrong, under the box it belongs to. */
import React from 'react';
import { TextInput } from 'react-native';
import renderer, { act } from 'react-test-renderer';

const mockLogin = jest.fn();
jest.mock('../src/services/loginApi', () => ({ login: (...a: unknown[]) => mockLogin(...a), maskSentTo: () => 'ab***@gmail.com' }));
jest.mock('../src/context/LanguageContext', () => ({ useLanguage: () => ({ lang: 'en' }) }));
jest.mock('../src/hooks/redux', () => ({ useAppDispatch: () => jest.fn() }));
jest.mock('../src/hooks/useColors', () => ({ useColors: () => ({}) }));
jest.mock('../src/context/ThemeContext', () => ({ useColors: () => ({}) }));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../src/ui', () => ({ NavHeader: () => null, Button: () => null, Avatar: () => null }));

import EmailLoginScreen from '../src/screens/EmailLoginScreen';
import { ErrorLine } from '../src/components/auth/AuthKit';
import { Button } from '../src/ui';
import { loginCopy } from '../src/i18n/loginCopy';

const t = loginCopy('en');
const navigation = { navigate: jest.fn(), goBack: jest.fn() };

async function attempt(id: string, password: string) {
  let tree!: renderer.ReactTestRenderer;
  await act(async () => { tree = renderer.create(<EmailLoginScreen navigation={navigation as any} route={{ params: undefined } as any} />); });
  const [idBox, passwordBox] = tree.root.findAllByType(TextInput);
  await act(async () => { idBox.props.onChangeText(id); passwordBox.props.onChangeText(password); });
  await act(async () => { tree.root.findByType(Button).props.onPress(); });
  // [under the first box, under the password]
  const lines = tree.root.findAllByType(ErrorLine).map(l => l.props.text);
  await act(async () => tree.unmount());
  return lines;
}

beforeEach(() => jest.clearAllMocks());

test('says what is missing or not complete, without asking the server', async () => {
  expect(await attempt('', '')).toEqual([t.noId, null]);
  expect(await attempt('abukawsar', '')).toEqual([null, t.noPassword]);
  expect(await attempt('abukawsar@gmail', 'x')).toEqual([t.badEmail, null]);
  expect(await attempt('+880 17123', 'x')).toEqual([t.badPhone, null]);
  expect(await attempt('abu kawsar', 'x')).toEqual([t.badUsername, null]);
  expect(mockLogin).not.toHaveBeenCalled();
});

test('says which one the server did not accept', async () => {
  const answer = (why: string) => mockLogin.mockResolvedValue({ kind: 'failed', why, message: '' });
  answer('no_account');
  expect(await attempt('abukawsar@gmail.com', 'x')).toEqual([t.noEmailAccount, null]);
  expect(await attempt('01712345678', 'x')).toEqual([t.noPhoneAccount, null]);
  // Too short for a phone number, but it could be a username: the server decides, the hint is about digits.
  expect(await attempt('0171234', 'x')).toEqual([t.noPhoneAccount, null]);
  expect(await attempt('abukawsar', 'x')).toEqual([t.noUsernameAccount, null]);
  answer('wrong_password');
  expect(await attempt('abukawsar@gmail.com', 'x')).toEqual([null, t.wrong_password]);
  answer('offline');
  expect(await attempt('abukawsar', 'x')).toEqual([null, t.offline]);
});

describe('an account this phone knows', () => {
  const open = async (prefill: string) => {
    let tree!: renderer.ReactTestRenderer;
    await act(async () => { tree = renderer.create(<EmailLoginScreen navigation={navigation as any} route={{ params: { prefill, account: { name: 'Abu', avatar: null } } } as any} />); });
    return tree;
  };

  test('asks only for the password and logs in with the saved email', async () => {
    mockLogin.mockResolvedValue({ kind: 'in' });
    const tree = await open('abu@gmail.com');
    const boxes = tree.root.findAllByType(TextInput);
    expect(boxes).toHaveLength(1);
    await act(async () => { boxes[0].props.onChangeText('secret '); });
    await act(async () => { tree.root.findByType(Button).props.onPress(); });
    expect(mockLogin).toHaveBeenCalledWith(expect.anything(), { email: 'abu@gmail.com', password: 'secret ' });
    await act(async () => tree.unmount());
  });

  test('shows the full form when the saved email no longer exists, or none was saved', async () => {
    mockLogin.mockResolvedValue({ kind: 'failed', why: 'no_account', message: '' });
    const tree = await open('abu@gmail.com');
    await act(async () => { tree.root.findByType(TextInput).props.onChangeText('x'); });
    await act(async () => { tree.root.findByType(Button).props.onPress(); });
    expect(tree.root.findAllByType(TextInput)).toHaveLength(2);
    expect(tree.root.findAllByType(ErrorLine)[0].props.text).toBe(t.noEmailAccount);
    await act(async () => tree.unmount());
    const none = await open('');
    expect(none.root.findAllByType(TextInput)).toHaveLength(2);
    await act(async () => none.unmount());
  });
});
