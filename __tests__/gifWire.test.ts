import { buildGifText, parseGifText } from '../src/services/v2/gifWire';
import { visibleText } from '../src/services/visibleText';

const url = 'https://media2.giphy.com/media/v1.abc/xT9/200w.gif';

test('a GIF travels as its own address, without the tracking part', () => {
  const text = buildGifText(`${url}?cid=123&ep=v1&rid=200w.gif&ct=g`, 200, 113)!;
  expect(text).toBe(`${url}?w=200&h=113`);
  // Older apps and the previews show any address ending like this as a photo.
  expect(text).toMatch(/^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?|$)/i);
  expect(parseGifText(text)).toEqual({ url, width: 200, height: 113 });
  expect(visibleText(text)).toBe('GIF');
});

test('only the provider, and only a bare address, counts', () => {
  for (const t of ['https://evil.com/a.gif', 'https://giphy.com.evil.com/a.gif', `look ${url}`, `${url}?x=1`, 'http://media.giphy.com/a.gif', '', null])
    expect(parseGifText(t)).toBeNull();
  expect(buildGifText('https://evil.com/a.gif', 1, 1)).toBeNull();
});
