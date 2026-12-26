jest.mock('../src/config/env', () => ({ API_BASE_URL: 'https://api.test' }));
import { fetchPerson } from '../src/services/person';
import { myQrLink, readQr } from '../src/services/qrLink';

it('reads back the code it makes', () => {
  expect(readQr(myQrLink('42'))).toEqual({ kind: 'person', id: '42' });
  expect(myQrLink('me')).toBeNull();
  expect(myQrLink('')).toBeNull();
});

it('reads people and group links, with or without www and extras', () => {
  expect(readQr(' https://www.hopenity.com/user/raihan.s/?ref=1 ')).toEqual({ kind: 'person', id: 'raihan.s' });
  expect(readQr('https://hopechat.chat/group/join/AbC-1')).toEqual({ kind: 'group', code: 'AbC-1' });
  expect(readQr('https://hopenity.com/group/join/x')).toEqual({ kind: 'group', code: 'x' });
});

it('ignores every other code', () => {
  for (const x of [undefined, '', 'hello', 'https://evil.com/user/1', 'https://hopenity.com.evil.com/user/1', 'https://evil.com/?u=https://hopenity.com/user/1', 'hopechat://auth?token=x', 'https://hopenity.com/user/', 'https://hopenity.com/user/%E0%A4%A', 'javascript:alert(1)']) {
    expect(readQr(x)).toBeNull();
  }
});

const reply = (status: number, responseObject?: unknown) => ({ ok: status < 400, status, json: async () => ({ responseObject }) });

it('takes the name from the server, by id and then by username', async () => {
  const f = (globalThis.fetch = jest.fn()) as jest.Mock;
  f.mockResolvedValueOnce(reply(404)).mockResolvedValueOnce(reply(200, { user_id: 7, name: 'Mitu', username: 'mitu', image: null, verification_status: 'VERIFIED' }));
  expect(await fetchPerson('mitu', 't')).toEqual({ id: '7', name: 'Mitu', username: 'mitu', image: null, verified: true });
  expect(f.mock.calls.map(c => c[0])).toEqual(['https://api.test/api/v1/users/mitu', 'https://api.test/api/v1/users/username/mitu']);
});

it('tells "no such person" from "could not ask"', async () => {
  const f = (globalThis.fetch = jest.fn()) as jest.Mock;
  f.mockResolvedValue(reply(404));
  expect(await fetchPerson('x', null)).toBe('none');
  f.mockResolvedValue(reply(503));
  expect(await fetchPerson('x', null)).toBe('failed');
  f.mockRejectedValue(new Error('offline'));
  expect(await fetchPerson('x', null)).toBe('failed');
});
