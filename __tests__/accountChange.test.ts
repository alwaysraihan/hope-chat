const mockKv = new Map<string, string>();
jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: (k: string) => mockKv.get(k), set: (k: string, v: string) => void mockKv.set(k, v) }) }));
const mockWipe = jest.fn();
const mockAside = jest.fn();
let mockOld: string | null = null;
jest.mock('../src/services/logout', () => ({ wipeAccountData: () => mockWipe() }));
jest.mock('../src/services/disappearing', () => ({ clearTimers: jest.fn() }));
jest.mock('../src/services/e2ee/archive', () => ({
  putAsideUnsaved: (who: string) => mockAside(who),
  historyOwner: (me: string[]) => (mockOld && !me.includes(mockOld) ? mockOld : null),
}));
import { beforeSignIn } from '../src/services/accountChange';

const signIn = (user: Record<string, unknown>) => beforeSignIn({ token: 'a.b.c', user } as never);
beforeEach(() => { mockKv.clear(); mockWipe.mockClear(); mockAside.mockClear(); mockOld = null; });

it('the same person coming back keeps everything, whichever of their ids the sign-in carries', () => {
  signIn({ user_id: 'cu1', id: 12, email: 'A@x.test' });
  signIn({ user_id: 'cu1' });
  signIn({ id: 12 });
  signIn({ email: 'a@x.test', id: 'other-form' });
  signIn({ id: 'other-form' });
  expect(mockWipe).not.toHaveBeenCalled();
});
it('somebody else starts clean, after the first person\'s unsaved messages were put aside', () => {
  signIn({ user_id: 'cu1', id: 12 });
  signIn({ user_id: 'cu2', id: 13 });
  expect(mockWipe).toHaveBeenCalledTimes(1);
  expect(mockAside.mock.calls.map(c => c[0])).toContain('cu1');
  signIn({ user_id: 'cu2', id: 13 });
  expect(mockWipe).toHaveBeenCalledTimes(1);
});
it('first run of this version: nothing happens for the person already here, but a stranger starts clean', () => {
  mockOld = 'cu1';
  signIn({ user_id: 'cu1' });
  expect(mockWipe).not.toHaveBeenCalled();
  mockKv.clear();
  signIn({ user_id: 'cu2' });
  expect(mockWipe).toHaveBeenCalledTimes(1);
});
