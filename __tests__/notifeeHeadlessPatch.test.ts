// @ts-nocheck
import * as fs from 'fs';
import * as path from 'path';

// Notification buttons pressed while the app is in the background (Hang up, Accept, Decline,
// Reply) reach JS through Notifee's headless task. On React Native 0.82+ Notifee mistook the app
// for the old architecture and crashed there, so every press was lost.
describe('Notifee headless task on bridgeless React Native', () => {
  const root = path.join(__dirname, '..');
  const patchFile = fs.readdirSync(path.join(root, 'patches')).find(f => f.startsWith('@notifee+react-native+'));

  it('is patched to treat a missing getBridgelessEnabled as bridgeless', () => {
    expect(patchFile).toBeTruthy();
    const patch = fs.readFileSync(path.join(root, 'patches', patchFile), 'utf8');
    expect(patch).toMatch(/\+\s+} catch \(NoSuchMethodException e\) \{/);
    expect(patch).toMatch(/\+\s+return true;/);
  });

  it('matches the installed Notifee version', () => {
    const installed = require('@notifee/react-native/package.json').version;
    expect(patchFile).toBe(`@notifee+react-native+${installed}.patch`);
  });
});
