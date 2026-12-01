/**
 * The চিঠি screens' language: Bangla by default, English on the switch. Remembered on the phone and
 * shared by the list and the letter screens (a change on one shows on the other right away).
 */
import { useEffect, useState } from 'react';
import { DeviceEventEmitter } from 'react-native';
import { createMMKV } from 'react-native-mmkv';

export type ChithiLang = 'bn' | 'en';

const kv = createMMKV({ id: 'hopechat-chithi' });
const EVENT = 'chithi:lang';

export const getChithiLang = (): ChithiLang => {
  try {
    return kv.getString('lang') === 'en' ? 'en' : 'bn';
  } catch {
    return 'bn';
  }
};

export function useChithiLang() {
  const [lang, setState] = useState<ChithiLang>(getChithiLang);
  useEffect(() => {
    const sub = DeviceEventEmitter.addListener(EVENT, (l: ChithiLang) => setState(l));
    return () => sub.remove();
  }, []);
  const setLang = (l: ChithiLang) => {
    try {
      kv.set('lang', l);
    } catch {
      /* optional */
    }
    DeviceEventEmitter.emit(EVENT, l);
  };
  return { lang, setLang };
}
