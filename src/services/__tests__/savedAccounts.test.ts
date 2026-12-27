jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => {}, remove: () => {} }) }));
import {
  clearAllSavedAccounts,
  isAccountRemoved,
  listSavedAccounts,
  removeSavedAccount,
  saveAccountFromBlob,
} from '../savedAccounts';

const blob = (id: number, name: string, token = 'tok' + id) => ({
  token,
  user: { user_id: id, name, email: `${name}@x.com` },
});

beforeEach(() => clearAllSavedAccounts());

test('saves several accounts, newest first', async () => {
  await saveAccountFromBlob(blob(1, 'amy'));
  await new Promise(r => setTimeout(r, 2));
  await saveAccountFromBlob(blob(2, 'bob'));
  const l = await listSavedAccounts();
  expect(l.map(a => a.userId)).toEqual(['2', '1']);
  expect(l[1].identifier).toBe('amy@x.com');
});

test('re-saving updates token without duplicating', async () => {
  await saveAccountFromBlob(blob(1, 'amy', 'old'));
  await saveAccountFromBlob(blob(1, 'amy', 'new'));
  const l = await listSavedAccounts();
  expect(l).toHaveLength(1);
  expect(l[0].blob.token).toBe('new');
});

test('remove deletes and tombstones; login again restores', async () => {
  await saveAccountFromBlob(blob(1, 'amy'));
  await saveAccountFromBlob(blob(2, 'bob'));
  await removeSavedAccount('1');
  expect((await listSavedAccounts()).map(a => a.userId)).toEqual(['2']);
  expect(await isAccountRemoved('1')).toBe(true);
  await saveAccountFromBlob(blob(1, 'amy'));
  expect(await isAccountRemoved('1')).toBe(false);
  expect(await listSavedAccounts()).toHaveLength(2);
});

test('ignores blobs without token or stable id', async () => {
  await saveAccountFromBlob({ token: '', user: { user_id: 3 } });
  await saveAccountFromBlob({ token: 'x', user: {} });
  await saveAccountFromBlob(null);
  expect(await listSavedAccounts()).toEqual([]);
});

test('concurrent saves do not clobber each other', async () => {
  await Promise.all([1, 2, 3, 4].map(i => saveAccountFromBlob(blob(i, 'u' + i))));
  expect(await listSavedAccounts()).toHaveLength(4);
});

test('keeps five accounts: a sixth takes the place of the one used longest ago', async () => {
  const clock = jest.spyOn(Date, 'now');
  let at = 5_000_000_000_000;
  const use = (id: string) => {
    clock.mockReturnValue((at += 1000));
    return saveAccountFromBlob({ token: `t${id}`, user: { user_id: id, name: id } });
  };
  for (const id of ['a', 'b', 'c', 'd', 'e']) await use(id);
  await use('a'); // used again, so now the newest
  await use('f');
  expect((await listSavedAccounts()).map(a => a.userId)).toEqual(['f', 'a', 'e', 'd', 'c']);
  clock.mockRestore();
});
