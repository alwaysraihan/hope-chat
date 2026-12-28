/* Makes the emoji pictures: `node scripts/emoji-sheet.js <folder>` with Microsoft's Fluent emoji in it (MIT, 3D style, 256 px,
 * from github.com/microsoft/fluentui-emoji), named by code point: 1f602.png, 1f44d_1f3fd.png. Writes a small picture for text
 * and the picker and a larger one for emoji on their own (src/assets/emoji), and src/components/emoji/pictures.ts. An emoji
 * they do not have (the flag) comes from our own drawing. A second path writes one overview picture to look at. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const babel = require('@babel/core');
const root = path.join(__dirname, '..');
require.extensions['.ts'] = (m, f) => m._compile(babel.transformSync(fs.readFileSync(f, 'utf8'), { filename: f, configFile: false, presets: [require.resolve('@react-native/babel-preset')] }).code, f);
const { emojiSvg, DRAWN } = require(path.join(root, 'src/components/emoji/art.ts'));
const code = e => [...e].map(c => c.codePointAt(0).toString(16)).join('_');
const from = process.argv[2];
const SMALL = 96, LARGE = 176;
(async () => {
  const all = new Map(fs.readdirSync(from).filter(f => f.endsWith('.png')).map(f => {
    const name = f.slice(0, -4);
    return [String.fromCodePoint(...name.split('_').map(h => parseInt(h, 16))), fs.readFileSync(path.join(from, f))];
  }));
  for (const e of DRAWN) if (!all.has(e)) all.set(e, await sharp(Buffer.from(emojiSvg(e)), { density: 288 }).resize(256, 256).png().toBuffer());
  const list = [...all.keys()].sort((a, b) => (code(a) < code(b) ? -1 : 1));
  if (process.argv[3]) {
    const cols = 24, s = 72;
    const tiles = await Promise.all(list.map(async (e, i) => ({ input: await sharp(all.get(e)).resize(60, 60).toBuffer(), left: (i % cols) * s + 6, top: Math.floor(i / cols) * s + 6 })));
    await sharp({ create: { width: cols * s, height: Math.ceil(list.length / cols) * s, channels: 3, background: '#F3F3F6' } }).composite(tiles).png().toFile(process.argv[3]);
  }
  const dir = path.join(root, 'src/assets/emoji');
  fs.mkdirSync(dir, { recursive: true });
  for (const f of fs.readdirSync(dir)) if (/^[el]_[0-9a-f_]+\.(png|webp)$/.test(f)) fs.unlinkSync(path.join(dir, f));
  const write = (e, letter, size) => sharp(all.get(e)).resize(size, size, { kernel: 'lanczos3' }).webp({ quality: 86, alphaQuality: 90, effort: 6 }).toFile(path.join(dir, `${letter}_${code(e)}.webp`));
  await Promise.all(list.flatMap(e => [write(e, 'e', SMALL), write(e, 'l', LARGE)]));
  const table = letter => list.map(e => `  '${e}': require('../../assets/emoji/${letter}_${code(e)}.webp'),`).join('\n');
  fs.writeFileSync(path.join(root, 'src/components/emoji/pictures.ts'),
    `/** Made by scripts/emoji-sheet.js. Do not edit. Fluent emoji by Microsoft, MIT licence: src/assets/emoji/LICENSE.txt */\nexport const EMOJI_PICTURES: Record<string, number> = {\n${table('e')}\n};\nexport const EMOJI_LARGE: Record<string, number> = {\n${table('l')}\n};\n`);
  console.log(list.length, 'emoji');
})();
