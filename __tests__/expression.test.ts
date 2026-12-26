jest.mock('react-native-mmkv', () => ({ createMMKV: () => ({ getString: () => undefined, set: () => undefined }) }));
import { searchEmoji, applySkinTone, bigEmojiCount, isBigEmoji, pushRecent, parseEffect, matchWordPreset, filterThemes, clampPct } from '../src/services/v2/expression';

describe('emoji search', () => {
  it('finds laugh by Bangla, romanised and English', () => {
    expect(searchEmoji('হাসি').map(i => i.e)).toContain('😂');
    expect(searchEmoji('hashi').map(i => i.e)).toContain('😂');
    expect(searchEmoji('laugh').map(i => i.e)).toContain('😂');
  });
  it('requires every word and returns nothing for a miss or blank', () => {
    expect(searchEmoji('zzzz')).toEqual([]);
    expect(searchEmoji('  ')).toEqual([]);
    expect(searchEmoji('brishti rain').map(i => i.e)).toContain('☔');
  });
  it('applies skin tone', () => {
    expect(applySkinTone('👍', 0)).toBe('👍');
    expect(applySkinTone('👍', 3)).toBe('👍\u{1F3FD}');
  });
});

describe('big emoji', () => {
  it('counts one to three emoji only', () => {
    expect(bigEmojiCount('🎉')).toBe(1);
    expect(bigEmojiCount('🎉 🥹')).toBe(2);
    expect(bigEmojiCount('🤲🤲🤲')).toBe(3);
    expect(bigEmojiCount('🤲🤲🤲🤲')).toBe(0);
    expect(isBigEmoji('hello 🎉')).toBe(false);
    expect(isBigEmoji('')).toBe(false);
  });
});

describe('helpers', () => {
  it('keeps recents unique, newest first, capped', () => {
    expect(pushRecent(['a', 'b', 'c'], 'b', 3)).toEqual(['b', 'a', 'c']);
    expect(pushRecent(['a', 'b', 'c'], 'd', 3)).toEqual(['d', 'a', 'b']);
  });
  it('treats unknown effects as plain', () => {
    expect(parseEffect('confetti')).toBe('confetti');
    expect(parseEffect('rm -rf')).toBeNull();
    expect(parseEffect(undefined)).toBeNull();
  });
  it('matches word presets and respects switches', () => {
    const on = { wordEffectsEnabled: true, wordEffectsOff: ['love'] };
    expect(matchWordPreset('শুভ জন্মদিন, আপু!', on)?.id).toBe('birthday');
    expect(matchWordPreset('Eid Mubarak!', on)?.effect).toBe('eid');
    expect(matchWordPreset('i love you', on)).toBeNull();
    expect(matchWordPreset('eid mubarak', { ...on, wordEffectsEnabled: false })).toBeNull();
  });
  it('filters themes and clamps', () => {
    const l = [{ group: 'Bangla' }, { group: 'Classic' }] as any;
    expect(filterThemes(l, 'Bangla')).toHaveLength(1);
    expect(filterThemes(l, 'All')).toHaveLength(2);
    expect(clampPct(70, 60)).toBe(60);
    expect(clampPct(-3)).toBe(0);
  });
});

describe('adapters with mocks off', () => {
  it('show only what the app draws itself', () => {
    jest.resetModules();
    jest.doMock('../src/services/v2/mockFlag', () => ({ V2_MOCKS_ENABLED: false }));
    const m = require('../src/services/v2/expression');
    expect(m.getStickerPacks().map((p: any) => p.id)).toEqual(['hope', 'biral', 'bhalu', 'chhana', 'bagha']);
    // Themes are drawn by the app itself, so they do not depend on sample data.
    expect(m.getThemeGallery()).toHaveLength(25);
  });
});
