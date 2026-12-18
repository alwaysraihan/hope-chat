import { useEffect, useState } from 'react';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { fetchStickerLibrary, type LibrarySticker, type StickerPack } from './storyHopenityApi';

/**
 * Ported from Hopenity Application/Utils/stickerLibrary.ts. The sticker library: what admin published, kept on the
 * phone so the sheet opens at once and works offline. Until the first successful load, the built-in stickers show.
 */

/** Stickers offered in the photo editor (Hopenity Application/Utils/photoEditorStickers.ts). */
export const PHOTO_EDITOR_STICKERS: string[] = Array.from(
  { length: 82 - 10 + 1 },
  (_, i) => `https://hopenity.nikolacdn.com/landing/icons/image%20${i + 10}.png`,
);

// Created lazily: MMKV must not be touched at module-evaluation time (see authSlice).
let _store: MMKV | null = null;
const store = (): MMKV => {
  if (!_store) _store = createMMKV({ id: 'hopechat-stickers' });
  return _store;
};
const KEY = 'library';
const REFRESH_AFTER_MS = 5 * 60 * 1000;

const WORDS: Array<[string, string, string]> = [
  ['জোস', '#FF4E8C', 'josh awesome'],
  ['উফ!', '#FF9F0A', 'uff oh'],
  ['অস্থির', '#7C5CFF', 'osthir amazing'],
  ['মন খারাপ', '#0A84FF', 'mon kharap sad'],
  ['ভাই ভাই', '#1FB37A', 'bhai friends'],
  ['হাহাহা', '#FF3B4E', 'haha funny'],
  ['সেরা', '#E11D48', 'sera best'],
  ['ধন্যবাদ', '#F59E0B', 'dhonnobad thanks'],
];

export const BUILT_IN_PACKS: StickerPack[] = [
  {
    id: -1,
    name: 'Bangla words',
    nameBn: 'বাংলা মুখের কথা',
    stickers: WORDS.map(([word, color, keywords], i) => ({
      id: -100 - i,
      kind: 'TEXT' as const,
      url: null,
      text: word,
      color,
      keywords,
    })),
  },
  {
    id: -2,
    name: 'Classic',
    nameBn: 'ক্লাসিক',
    stickers: PHOTO_EDITOR_STICKERS.map((url, i) => ({
      id: -1000 - i,
      kind: 'IMAGE' as const,
      url,
      text: null,
      color: null,
      keywords: '',
    })),
  },
];

const readCache = (): StickerPack[] | null => {
  try {
    const raw = store().getString(KEY);
    const packs = raw ? JSON.parse(raw) : null;
    return Array.isArray(packs) ? packs : null;
  } catch {
    return null;
  }
};

let fetchedAt = 0;
let inFlight: Promise<StickerPack[] | null> | null = null;

export const refreshStickerLibrary = (): Promise<StickerPack[] | null> => {
  if (Date.now() - fetchedAt < REFRESH_AFTER_MS) return Promise.resolve(null);
  inFlight =
    inFlight ??
    fetchStickerLibrary()
      .then(res => {
        const packs = res?.responseObject?.packs;
        if (!res?.success || !Array.isArray(packs)) return null;
        fetchedAt = Date.now();
        try {
          store().set(KEY, JSON.stringify(packs));
        } catch {
          /* best-effort */
        }
        return packs;
      })
      .catch(() => null)
      .finally(() => {
        inFlight = null;
      });
  return inFlight;
};

export const currentStickerPacks = (): StickerPack[] => readCache() ?? BUILT_IN_PACKS;

export const useStickerLibrary = (): StickerPack[] => {
  const [packs, setPacks] = useState<StickerPack[]>(currentStickerPacks);
  useEffect(() => {
    let alive = true;
    void refreshStickerLibrary().then(next => {
      if (alive && next) setPacks(next);
    });
    return () => {
      alive = false;
    };
  }, []);
  return packs;
};

/** Stickers whose search words (or word, or pack name) contain what was typed, Bangla or English. */
export const searchStickers = (packs: StickerPack[], query: string): LibrarySticker[] => {
  const q = query.trim().toLowerCase();
  if (!q) return [];
  return packs.flatMap(p => {
    const wholePack = p.name.toLowerCase().includes(q) || (p.nameBn ?? '').includes(q);
    return p.stickers.filter(
      s => wholePack || s.keywords.toLowerCase().includes(q) || (s.text ?? '').toLowerCase().includes(q),
    );
  });
};
