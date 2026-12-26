/* Turns the starter packs (src/components/stickers/starterPacks.ts) into pictures for the app.
 * `node scripts/sticker-packs.js` writes them; with a path as argument it writes one overview picture instead. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const babel = require('@babel/core');
const root = path.join(__dirname, '..');
require.extensions['.ts'] = (m, f) => m._compile(babel.transformSync(fs.readFileSync(f, 'utf8'), { filename: f, configFile: false, presets: [require.resolve('@react-native/babel-preset')] }).code, f);
const { stickerSvg } = require(path.join(root, 'src/components/stickers/kit.ts'));
const { STARTER } = require(path.join(root, 'src/components/stickers/starterPacks.ts'));
const draw = (r, px) => sharp(Buffer.from(stickerSvg(r, px)));
const all = STARTER.flatMap(p => p.stickers);
(async () => {
  if (process.argv[2]) {
    const s = 150, cols = 12;
    const tiles = await Promise.all(all.map(async (r, i) => ({ input: await draw(r, s - 6).png().toBuffer(), left: (i % cols) * s + 3, top: Math.floor(i / cols) * s + 3 })));
    await sharp({ create: { width: cols * s, height: Math.ceil(all.length / cols) * s, channels: 3, background: '#DDE6F2' } }).composite(tiles).png().toFile(process.argv[2]);
    return;
  }
  const dir = path.join(root, 'src/assets/stickers');
  fs.mkdirSync(dir, { recursive: true });
  const name = id => id.replace(/-/g, '_');
  await Promise.all(all.map(async r => fs.writeFileSync(path.join(dir, `st_${name(r.id)}.webp`), await draw(r, 360).webp({ quality: 82, alphaQuality: 90, effort: 6 }).toBuffer())));
  fs.writeFileSync(path.join(root, 'src/components/stickers/pictures.ts'),
    `/** Made by scripts/sticker-packs.js. Do not edit. */\nexport const STICKER_PICTURES: Record<string, number> = {\n${all.map(r => `  '${r.id}': require('../../assets/stickers/st_${name(r.id)}.webp'),`).join('\n')}\n};\n`);
  console.log(all.length, 'stickers');
})();
