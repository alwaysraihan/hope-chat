jest.mock('../../config/env', () => ({ API_BASE_URL: 'https://api.test' }));
jest.mock('../../redux/store', () => ({ store: { getState: () => ({ auth: { token: 'tok' } }) } }));
let mockCustom: { word: string; emoji: string }[] = [];
jest.mock('../chatPrefs', () => ({
  matchWordEffect: (text: string) =>
    mockCustom.find(e => text.toLowerCase().includes(e.word.toLowerCase())) ?? null,
}));
jest.mock('react-native-mmkv', () => {
  const m = new Map<string, string>();
  return { createMMKV: () => ({ getString: (k: string) => m.get(k), set: (k: string, v: string) => { m.set(k, v); } }) };
});

import { acceptRelayedEffect, effectForText } from '../wordEffectMatch';

const on = { wordEffectsEnabled: true, wordEffectsOff: ['love'] };
const off = { wordEffectsEnabled: false, wordEffectsOff: [] };

beforeEach(() => { mockCustom = []; });

describe('effectForText', () => {
  it('plays the built-in phrases, English and Bangla', () => {
    expect(effectForText('Happy birthday bro!', on)?.emoji).toBe('🎈');
    expect(effectForText('ঈদ মোবারক', on)?.emoji).toBe('🌙');
    expect(effectForText('Congratulations on the job', on)?.emoji).toBe('🎉');
  });

  it('respects a phrase switched off (love is off by default)', () => {
    expect(effectForText('i love you', on)).toBeNull();
    expect(effectForText('i love you', { wordEffectsEnabled: true, wordEffectsOff: [] })?.emoji).toBe('❤️');
  });

  it('prefers a saved word over a built-in phrase', () => {
    mockCustom = [{ word: 'birthday', emoji: '🥳' }];
    expect(effectForText('happy birthday', on)?.emoji).toBe('🥳');
  });

  it('the master switch turns off saved words and phrases alike', () => {
    mockCustom = [{ word: 'yay', emoji: '🥳' }];
    expect(effectForText('yay happy birthday', off)).toBeNull();
  });

  it('ignores plain text and empty messages', () => {
    expect(effectForText('see you tomorrow', on)).toBeNull();
    expect(effectForText('', on)).toBeNull();
    expect(effectForText(undefined, on)).toBeNull();
  });
});

describe('acceptRelayedEffect', () => {
  it('follows my master switch', () => {
    expect(acceptRelayedEffect('yay', on)).toBe(true);
    expect(acceptRelayedEffect('yay', off)).toBe(false);
  });

  it('follows my switch for a built-in phrase the peer relayed', () => {
    expect(acceptRelayedEffect('i love you', on)).toBe(false);
    expect(acceptRelayedEffect('happy birthday', on)).toBe(true);
  });
});
