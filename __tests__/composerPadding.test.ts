import { composerBottomPadding } from '../src/utils/composerPadding';

it('keeps the message box clear of the Android bar, whatever the phone reports', () => {
  expect(composerBottomPadding(false, 0, 'android')).toBe(24);
  expect(composerBottomPadding(false, 16, 'android')).toBe(24);
  expect(composerBottomPadding(false, 48, 'android')).toBe(56);
  expect(composerBottomPadding(false, 34, 'ios')).toBe(26);
  expect(composerBottomPadding(false, 0, 'ios')).toBe(8);
  expect(composerBottomPadding(true, 48, 'android')).toBe(8);
});
