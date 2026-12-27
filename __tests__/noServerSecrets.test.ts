// @ts-nocheck -- reads source files with node modules the app has no types for
import fs from 'fs';
import path from 'path';

const ROOT = path.join(__dirname, '..');
const SECRET = /LIVEKIT_(API_KEY|API_SECRET|ISSUER_SECRET)/;

/** Walked in Node rather than with grep: on Windows the shell reads the `|` in the pattern as a pipe. */
function filesUnder(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(e => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? filesUnder(p) : [p];
  });
}

/** Every name imported from @env is copied into the published app. */
it('the app never reads a server key or secret from .env', () => {
  const files = [...filesUnder(path.join(ROOT, 'src')), path.join(ROOT, 'App.tsx')];
  const hits = files.filter(f => SECRET.test(fs.readFileSync(f, 'utf8'))).map(f => path.relative(ROOT, f));
  expect(hits).toEqual([]);
});
