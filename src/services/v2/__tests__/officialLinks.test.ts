// @ts-nocheck -- reads the navigator file with node modules the app has no types for
import fs from 'fs';
import path from 'path';
import { OFFICIAL_SCREENS, officialTarget } from '../officialLinks';

it('opens HopeChat screens, tabs included', () => {
  expect(officialTarget('hopechat://my-bookings')).toEqual({ kind: 'screen', name: 'MyBookings' });
  expect(officialTarget('hopechat://booking')).toEqual({ kind: 'screen', name: 'BottomTab', params: { screen: 'Booking' } });
  expect(officialTarget('hopechat://hope-ai')).toEqual({ kind: 'screen', name: 'BottomTab', params: { screen: 'Home', params: { hope: true } } });
  expect(officialTarget('hopechat://book/12?name=Raihan%20S')).toEqual({ kind: 'screen', name: 'BookCall', params: { targetUserId: '12', targetName: 'Raihan S' } });
  expect(officialTarget('hopechat://join/AbC-1')).toEqual({ kind: 'screen', name: 'JoinGroup', params: { inviteCode: 'AbC-1' } });
});
it('opens one person: their chat, or their booking page', () => {
  expect(officialTarget('hopechat://chat/ck1?name=Support')).toEqual({ kind: 'chat', peerId: 'ck1', name: 'Support' });
  expect(officialTarget('hopechat://person/12?name=Mitu')).toEqual({ kind: 'screen', name: 'BookingPerson', params: { userId: '12', name: 'Mitu' } });
  expect(officialTarget('hopechat://chat')).toBeNull();
});
it('opens Hopenity screens that need no id, and offers the app where the website has no such page', () => {
  expect(officialTarget('https://hopenity.com/wallet')).toEqual({ kind: 'hopenity', app: 'hopenity://hopenity.com/wallet', web: 'https://hopenity.com/wallet' });
  expect(officialTarget('https://hopenity.com/hangouts')).toEqual({ kind: 'hopenity', app: 'hopenity://hopenity.com/hangouts', web: 'https://hopenity.com/get' });
  expect(officialTarget('https://hopenity.com/wallet/recharge')).toMatchObject({ kind: 'web' });
});
it('sends Hopenity and Hoppi links to the app, website-only pages to the browser', () => {
  expect(officialTarget('https://www.hopenity.com/post/9')).toMatchObject({ kind: 'hopenity', app: 'hopenity://hopenity.com/post/9' });
  expect(officialTarget('https://hopenity.com')).toMatchObject({ kind: 'hopenity', app: 'hopenity://hopenity.com/' });
  expect(officialTarget('https://hoppi.live/product/a?ref=1')).toMatchObject({ kind: 'hopenity', app: 'hopenity://hoppi.live/product/a?ref=1' });
  expect(officialTarget('https://hopenity.com/blog')).toEqual({ kind: 'web', web: 'https://hopenity.com/blog' });
  expect(officialTarget('https://hopenity.com.evil.com/post/9')).toMatchObject({ kind: 'web' });
});
it('opens nothing it does not know', () => {
  for (const l of [undefined, '', 'www.hopneity.com', 'javascript:alert(1)', 'http://x.com', 'hopechat://auth?token=x', 'hopechat://constructor', 'hopechat://someday']) expect(officialTarget(l)).toBeNull();
});
it('every listed screen exists in the app', () => {
  const nav = fs.readFileSync(path.join(__dirname, '../../../navigation/RootNavigator.tsx'), 'utf8');
  for (const s of Object.values(OFFICIAL_SCREENS)) expect(nav).toContain(`name="${s.name}"`);
});
