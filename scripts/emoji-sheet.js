/* Draws HopeChat's emoji. `node scripts/emoji-sheet.js` writes the small pictures used inside text and in the picker
 * (src/assets/emoji), and with a path as argument one overview picture to look at. Run it after changing the drawings. */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');
const babel = require('@babel/core');
const root = path.join(__dirname, '..');
require.extensions['.ts'] = (m, f) => m._compile(babel.transformSync(fs.readFileSync(f, 'utf8'), { filename: f, configFile: false, presets: [require.resolve('@react-native/babel-preset')] }).code, f);
const { emojiSvg, DRAWN } = require(path.join(root, 'src/components/emoji/art.ts'));
const code = e => [...e].map(c => c.codePointAt(0).toString(16)).join('_');
const png = (e, size) => sharp(Buffer.from(emojiSvg(e)), { density: 72 * (size / 64) * 2 }).resize(size, size).png({ palette: true, quality: 92, effort: 10 }).toBuffer();
(async () => {
  if (process.argv[2]) {
    const cols = 16, s = 88;
    const tiles = await Promise.all(DRAWN.map(async (e, i) => ({ input: await png(e, 72), left: (i % cols) * s + 8, top: Math.floor(i / cols) * s + 8 })));
    await sharp({ create: { width: cols * s, height: Math.ceil(DRAWN.length / cols) * s, channels: 3, background: '#F3F3F6' } }).composite(tiles).png().toFile(process.argv[2]);
    return;
  }
  const dir = path.join(root, 'src/assets/emoji');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  await Promise.all(DRAWN.map(async e => fs.writeFileSync(path.join(dir, `e_${code(e)}.png`), await png(e, 96))));
  fs.writeFileSync(path.join(root, 'src/components/emoji/pictures.ts'),
    `/** Made by scripts/emoji-sheet.js. Do not edit. */\nexport const EMOJI_PICTURES: Record<string, number> = {\n${DRAWN.map(e => `  '${e}': require('../../assets/emoji/e_${code(e)}.png'),`).join('\n')}\n};\n`);
  console.log(DRAWN.length, 'emoji');
})();
