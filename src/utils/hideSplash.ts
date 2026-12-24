import BootSplash from 'react-native-bootsplash';

/**
 * Lets go of the native splash, whose circle animation (SplashCircle, native) goes with it. Two frames first, so the
 * first screen's heavy frame does not swallow the fade. `now` skips the fade, for an incoming call.
 */
export function hideSplash(now: boolean): void {
  if (now) {
    void BootSplash.hide({ fade: false }).catch(() => {});
    return;
  }
  requestAnimationFrame(() => requestAnimationFrame(() => {
    void BootSplash.hide({ fade: true }).catch(() => {});
  }));
}
