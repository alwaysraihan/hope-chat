jest.mock('react-native-mmkv', () => {
  const mockMem: Record<string, Map<string, unknown>> = {};
  return {
  createMMKV: ({ id }: { id: string }) => {
    const m = (mockMem[id] ??= new Map());
    return { getString: (k: string) => m.get(k), set: (k: string, v: unknown) => m.set(k, v), contains: (k: string) => m.has(k), getBoolean: (k: string) => m.get(k), getNumber: (k: string) => m.get(k), remove: (k: string) => m.delete(k) };
  },
  };
});
jest.mock('react-native-fs', () => ({ __esModule: true, default: { DocumentDirectoryPath: '/docs', unlink: async () => undefined } }));
let mockServer: string | null = null;
let mockAnswer = 'ok';
jest.mock('../src/services/userSettingsService', () => ({
  fetchChatTheme: async () => mockServer,
  saveChatTheme: async (_c: string, v: string) => { if (mockAnswer === 'ok') mockServer = v; return mockAnswer; },
}));

import { applyRemoteLook, decodeLook, sharedValue, shareQuickReactions } from '../src/services/chatLook';
import { chatInfoLine, quickLineText } from '../src/services/chatInfoLineText';
import { getConvAppearance, getEffectiveQuickReaction, getEffectiveReactionPalette, setConvAppearance } from '../src/services/chatPrefs';

const row = ['❤️', '😂', '😮', '😢', '👍🏽', '❤️‍🔥'];
beforeEach(() => { mockServer = null; mockAnswer = 'ok'; });

it('reaches the other phone, and older apps do not take it for a theme', async () => {
  expect(await shareQuickReactions('mine', { quick: '🔥', palette: row }, 't', false)).toBe(true);
  expect(mockServer!.startsWith('0|q=')).toBe(true);
  expect(mockServer!.length).toBeLessThan(200);
  expect(decodeLook(mockServer)).toBeNull(); // what a phone from before this does with it
  expect(applyRemoteLook('theirs', mockServer)).toBe(true);
  expect(getEffectiveQuickReaction('theirs')).toBe('🔥');
  expect(getEffectiveReactionPalette('theirs')).toEqual(row);
  expect(getConvAppearance('theirs').themePresetId).toBeUndefined();
  expect(applyRemoteLook('theirs', mockServer)).toBe(false);
});

it('keeps the theme on the server, and leaves a private photo alone', async () => {
  mockServer = '3|w=hoppi|c=|b=0|d=0|n=70';
  setConvAppearance('photo', { themePresetId: 3, wallpaperUri: 'hcfile:me.jpg', sharedLook: mockServer });
  await shareQuickReactions('x', { quick: '😂' }, 't', false);
  expect(mockServer!.startsWith('3|w=hoppi|c=|b=0|d=0|n=70|q=😂')).toBe(true);
  expect(applyRemoteLook('photo', mockServer)).toBe(true);
  expect(getConvAppearance('photo').wallpaperUri).toBe('hcfile:me.jpg');
  expect(sharedValue('x', '5')).toMatch(/^5\|q=😂/); // changing the theme later keeps them
});

it('a theme from an older app does not remove them', async () => {
  await shareQuickReactions('y', { quick: '🎉' }, 't', false);
  applyRemoteLook('y', '4');
  expect(getEffectiveQuickReaction('y')).toBe('🎉');
});

it('goes back when it could not be saved', async () => {
  const before = getEffectiveQuickReaction('z');
  mockAnswer = 'failed';
  expect(await shareQuickReactions('z', { quick: '💯' }, 't', false)).toBe(false);
  expect(getEffectiveQuickReaction('z')).toBe(before);
});

it('takes only emoji from the other side', () => {
  for (const bad of ['0|q=hello 😂', '0|q=😂', '0|q=', `0|q=${Array(9).fill('😂').join(' ')}`]) expect(applyRemoteLook('bad', bad)).toBe(false);
});

it('says so in the chat', () => {
  expect(chatInfoLine(quickLineText('🔥'), true)).toBe('You changed the quick reaction to 🔥');
  expect(chatInfoLine(quickLineText('🔥'), false, 'Kawsar')).toBe('Kawsar changed the quick reaction to 🔥');
});
