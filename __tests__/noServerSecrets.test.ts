// @ts-nocheck -- reads source files with node modules the app has no types for
import { execSync } from 'child_process';

/** Every name imported from @env is copied into the published app. */
it('the app never reads a server key or secret from .env', () => {
  const hits = execSync("grep -rlE 'LIVEKIT_(API_KEY|API_SECRET|ISSUER_SECRET)' src App.tsx || true", { encoding: 'utf8' });
  expect(hits.trim()).toBe('');
});
