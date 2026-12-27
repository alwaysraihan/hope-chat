import FastImage from '@d11/react-native-fast-image';
import { getInstalledPackIds, getRecentStickers, getStickerPacks, gifsUsed, loadGifs, refreshStickers } from './expression';
import { autoDownloadNow } from './interactive';
import { parseSticker } from './stickerWire';

/** Tiles on the first screen of GIFs. */
const GIFS = 10;
let warmed = false;

/** Once per run, when the app is quiet: the person's sticker packs and the list of GIFs, with the GIFs themselves for people who send them.
 * The tray then opens full. */
export async function warmExpression(): Promise<void> {
  if (warmed || !autoDownloadNow('photo')) return;
  warmed = true;
  if (!(await refreshStickers())) warmed = false; // offline: next time
  const ids = getInstalledPackIds();
  const texts = [...getRecentStickers(), ...getStickerPacks().filter(p => ids.includes(p.id)).flatMap(p => p.stickers)];
  const urls = [...new Set(texts.map(t => parseSticker(t)?.url).filter((u): u is string => !!u))];
  if (urls.length) FastImage.preload(urls.map(uri => ({ uri, cache: FastImage.cacheControl.immutable })));
  const { items } = await loadGifs('');
  if (gifsUsed() && items.length) FastImage.preload(items.slice(0, GIFS).map(g => ({ uri: g.url })));
}
