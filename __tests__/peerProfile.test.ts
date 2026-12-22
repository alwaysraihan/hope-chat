import { hopenityProfileUrl, resolvePeerHopenityId, usernameFor } from '../src/utils/peerProfile';

describe('hopenityProfileUrl', () => {
  it('builds the web profile link from a username or id', () => {
    expect(hopenityProfileUrl('rahim')).toBe('https://hopenity.com/user/rahim');
    expect(hopenityProfileUrl(42)).toBe('https://hopenity.com/user/42');
    expect(hopenityProfileUrl('a b/c')).toBe('https://hopenity.com/user/a%20b%2Fc');
  });
  it('returns null when there is no person to open', () => {
    for (const v of ['', '  ', 'unknown', null, undefined]) expect(hopenityProfileUrl(v)).toBeNull();
  });
});

describe('resolvePeerHopenityId', () => {
  it('prefers the conversation peer id', () => {
    expect(resolvePeerHopenityId('u2', [{ user: { _id: 'u3' } }], 'u1')).toBe('u2');
  });
  it('falls back to a cached sender who is not me', () => {
    const cached = [{ user: { _id: 'u1' } }, { user: { _id: 'unknown' } }, { user: { _id: 'u2' } }];
    expect(resolvePeerHopenityId(undefined, cached, 'u1')).toBe('u2');
  });
  it('gives nothing rather than guessing', () => {
    expect(resolvePeerHopenityId(undefined, [{ user: { _id: 'u1' } }], 'u1')).toBeUndefined();
  });
});

describe('usernameFor', () => {
  it('takes only the exact user', () => {
    const results = [{ user_id: 'a', username: 'wrong' }, { user_id: 'b', username: ' right ' }];
    expect(usernameFor('b', results)).toBe('right');
    expect(usernameFor('c', results)).toBeUndefined();
    expect(usernameFor('b', undefined)).toBeUndefined();
  });
});
