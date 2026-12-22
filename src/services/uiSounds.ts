import { AppState, NativeModules } from 'react-native';

import { getInAppSounds } from './v2/notifPrefs';

type NativeUiSounds = { playUiSound?: (name: string) => void };

const native = NativeModules.HopeChatCallRingtone as NativeUiSounds | undefined;

/** The short "message sent" sound. No-op on binaries without the native method. */
export function playSentSound(): void {
  if (AppState.currentState !== 'active' || !getInAppSounds()) return;
  native?.playUiSound?.('sent');
}
