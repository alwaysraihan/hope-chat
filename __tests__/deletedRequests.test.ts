jest.mock('react-native-mmkv', () => {
  const mem: Record<string, number> = {};
  return { createMMKV: () => ({ getNumber: (k: string) => mem[k], set: (k: string, v: number) => { mem[k] = v; } }) };
});
import { isRequestDeleted, rememberDeletedRequest } from '../src/services/v2/deletedRequests';

test('a deleted request stays hidden until a newer message arrives', () => {
  rememberDeletedRequest('7', false, 1000);
  expect(isRequestDeleted('7', false, 900)).toBe(true);
  expect(isRequestDeleted('7', false, null)).toBe(true);
  expect(isRequestDeleted('7', false, 1001)).toBe(false);
});

test('v1 and v2 chats that share an id do not affect each other', () => {
  rememberDeletedRequest('8', true, 1000);
  expect(isRequestDeleted('8', false, 900)).toBe(false);
});
