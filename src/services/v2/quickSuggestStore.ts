import { createMMKV } from 'react-native-mmkv';
import { recordPick, type Usage } from './quickSuggest';

/** Phone-only storage for automatic quick replies: the on/off switch and the pick counts. Never sent anywhere. */
let _kv: ReturnType<typeof createMMKV> | null = null;
function kv() {
  if (!_kv) _kv = createMMKV({ id: 'hc-quick' });
  return _kv;
}

export function getAutoSuggest(): boolean {
  return kv().getString('auto') !== 'off';
}
export function setAutoSuggest(on: boolean) {
  kv().set('auto', on ? 'on' : 'off');
}
export function getQuickUsage(): Usage {
  try {
    return JSON.parse(kv().getString('usage') ?? '{}') as Usage;
  } catch {
    return {};
  }
}
/** Nothing is counted while suggestions are switched off. */
export function notePick(text: string, now: Date = new Date()) {
  if (getAutoSuggest()) kv().set('usage', JSON.stringify(recordPick(getQuickUsage(), text, now)));
}
/** Logout. */
export function clearQuickUsage() {
  kv().set('usage', '{}');
}
