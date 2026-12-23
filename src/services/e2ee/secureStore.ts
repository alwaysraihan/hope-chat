/**
 * The stores that hold chat keys and decrypted messages, locked with a key kept in the iPhone keychain / Android
 * Keystore (native: HopeChatSecure.storeKey). Copying the app's files off a phone no longer gives anyone the chat keys.
 *
 * An existing plain store is copied once into a locked one, then emptied. If the phone cannot give us the key, a store
 * that is still plain stays plain; one that is already locked is not opened, because opening it without its key would
 * wipe it.
 */
import { NativeModules } from 'react-native';
import { createMMKV, type MMKV } from 'react-native-mmkv';

const open = new Map<string, MMKV>();
let key: string | null = null;

function storeKey(): string {
  if (key) return key;
  try {
    key = (NativeModules.HopeChatSecure as { storeKey?: () => string } | undefined)?.storeKey?.() || null;
  } catch {
    key = null;
  }
  return key ?? '';
}

const LOCKED = 'locked';
const MARK = '__hc_opened';

export function openSecureStore(id: string): MMKV {
  const known = open.get(id);
  if (known) return known;
  const state = createMMKV({ id: 'hopechat-secure-stores-v1' });
  const k = storeKey();
  const locked = state.getString(id) === LOCKED;
  if (!k) {
    if (locked) throw new Error('secure-store-unavailable');
    return createMMKV({ id }); // not remembered: try again next time
  }
  const store = createMMKV({ id: `${id}.locked`, encryptionKey: k, encryptionType: 'AES-256' });
  if (!locked) {
    const plain = createMMKV({ id });
    store.clearAll(); // a copy that was interrupted
    for (const name of plain.getAllKeys()) {
      const text = plain.getString(name);
      const flag = text === undefined ? plain.getBoolean(name) : undefined;
      if (text !== undefined) store.set(name, text);
      else if (flag !== undefined) store.set(name, flag);
    }
    store.set(MARK, '1');
    state.set(id, LOCKED);
    plain.clearAll();
    plain.trim();
  } else if (store.getString(MARK) !== '1') {
    // The phone lost its key (Android Keystore reset): nothing readable is left, so begin again like a new install.
    store.clearAll();
    store.set(MARK, '1');
  }
  open.set(id, store);
  return store;
}
