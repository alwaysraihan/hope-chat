import reducer, { clearAuth, setFreshProfile, setHopenitySession } from '../src/redux/features/auth/authSlice';
import { photoOf } from '../src/services/accountPhoto';
import { otherCdnUrl } from '../src/utils/cdn';

const session = (user: object) => setHopenitySession({ blob: { token: 'a.b.c', user } as any });
const fresh = { userId: '7', displayName: 'Asfak', avatarUrl: 'https://cdn.hopenity.com/photos/new.webp', isVerified: true };

it('finds the photo behind empty fields, on the right CDN', () => {
  expect(photoOf({ profile_image: '', image: 'photos/a.webp', cdn_no: 2 })).toBe('https://cdn.hopenity.com/photos/a.webp');
  expect(photoOf({ image: 'photos/a.webp' })).toBe('https://hopenity.nikolacdn.com/photos/a.webp');
  expect(photoOf({ avatar: null, photo: ' ' })).toBeNull();
});

it('gives the other CDN for our own files only', () => {
  expect(otherCdnUrl('https://hopenity.nikolacdn.com/p/a.webp')).toBe('https://cdn.hopenity.com/p/a.webp');
  expect(otherCdnUrl('https://cdn.hopenity.com/p/a.webp')).toBe('https://hopenity.nikolacdn.com/p/a.webp');
  expect(otherCdnUrl('https://example.com/p/a.webp')).toBeNull();
  expect(otherCdnUrl(null)).toBeNull();
});

it('keeps what the server said when Hopenity saves its older copy again', () => {
  let s = reducer(undefined, session({ user_id: 7, name: 'Old' }));
  s = reducer(s, setFreshProfile(fresh));
  s = reducer(s, session({ user_id: 7, name: 'Old' }));
  expect(s.profile).toMatchObject({ displayName: 'Asfak', avatarUrl: fresh.avatarUrl, isVerified: true });
  expect(s.giftedChatUser).toEqual({ _id: '7', name: 'Asfak' });
});

it('never puts one account\'s photo on another', () => {
  let s = reducer(undefined, session({ user_id: 8, name: 'Other' }));
  s = reducer(s, setFreshProfile(fresh));
  expect(s.profile).toMatchObject({ userId: '8', displayName: 'Other', avatarUrl: null, isVerified: false });
  expect(reducer(s, clearAuth()).fresh).toBeNull();
});
