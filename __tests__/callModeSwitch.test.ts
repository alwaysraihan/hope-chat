import { beginModeSwitch, carryCallAcrossSwitch, isModeSwitching, takeCarriedCall } from '../src/services/callTransitionGuard';

it('a voice to video switch hands the talk start to the next screen exactly once', () => {
  expect(isModeSwitching()).toBe(false);
  beginModeSwitch();
  expect(isModeSwitching()).toBe(true);
  carryCallAcrossSwitch('c1', 1000);
  expect(takeCarriedCall('c1')).toBe(1000);
  expect(takeCarriedCall('c1')).toBeNull();
});
it('a hand-over for another chat or an old one is ignored', () => {
  carryCallAcrossSwitch('c1', 1000);
  expect(takeCarriedCall('c2')).toBeNull();
  carryCallAcrossSwitch('c1', 1000);
  expect(takeCarriedCall('c1', Date.now() + 11_000)).toBeNull();
});
