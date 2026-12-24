import { TAB_SWIPE, dragOffset, swipeTarget } from '../src/utils/tabSwipe';
import { burstFor } from '../src/utils/wordmarkPlay';
import { markSplashReady, onSplashReady } from '../src/components/splash/splashSignal';
import { performLogout } from '../src/services/logout';
import { clearOtherAccountRequest, otherAccountRequested, switchToOtherAccount } from '../src/services/otherAccountSignIn';

jest.mock('../src/services/logout', () => ({ performLogout: jest.fn() }));

describe('tab swipe', () => {
  const W = 400;
  it('turns one page when dragged far or flicked, else springs back', () => {
    expect(swipeTarget(1, -W * 0.4, 0, W, 5)).toBe(2);
    expect(swipeTarget(1, W * 0.4, 0, W, 5)).toBe(0);
    expect(swipeTarget(1, -40, -TAB_SWIPE.velocity, W, 5)).toBe(2);
    expect(swipeTarget(1, -40, 0, W, 5)).toBe(1);
    // flung back the way it came
    expect(swipeTarget(1, -W * 0.5, 900, W, 5)).toBe(1);
  });
  it('never leaves the ends', () => {
    expect(swipeTarget(0, W, 900, W, 5)).toBe(0);
    expect(swipeTarget(4, -W, -900, W, 5)).toBe(4);
    expect(dragOffset(0, 200, W, 5)).toBe(-0);
    expect(dragOffset(4, -200, W, 5)).toBe(-4 * W);
    expect(dragOffset(1, -9999, W, 5)).toBe(-2 * W);
  });
});

it('varies the wordmark play from tap to tap', () => {
  expect(new Set([0, 1, 2].map(n => burstFor(n).move)).size).toBe(3);
  expect(burstFor(0).particles.length).not.toBe(burstFor(1).particles.length);
});

it('tells the splash once, also when it asks late', () => {
  markSplashReady(true);
  markSplashReady(false);
  const cb = jest.fn();
  onSplashReady(cb)();
  expect(cb.mock.calls).toEqual([[true]]);
});

it('marks another-account sign-in before logging out safely', () => {
  (performLogout as jest.Mock).mockImplementation(() => expect(otherAccountRequested()).toBe(true));
  const dispatch = jest.fn();
  switchToOtherAccount(dispatch, false);
  expect(performLogout).toHaveBeenCalledWith(dispatch, { removeFromDevice: false });
  clearOtherAccountRequest();
  expect(otherAccountRequested()).toBe(false);
});
