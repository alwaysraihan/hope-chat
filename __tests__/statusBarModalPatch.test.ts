// @ts-nocheck -- reads source files with node modules the app has no types for
import fs from 'fs';
import path from 'path';

// On Android, react-native-keyboard-controller replaces React Native's StatusBarManager. Its setStyle only
// reached the activity window, so a full-screen Modal (photo preview before sending) kept the dark icons it
// copied when it opened: an invisible clock on black. The patch also calls React Native's own module, which
// updates open Modal windows. Keep both the patch and the R8 rule the reflection call needs.
const root = path.join(__dirname, '..');

describe('status bar icons reach Android Modals', () => {
  it('the keyboard-controller patch forwards setStyle to React Native', () => {
    const patch = fs
      .readdirSync(path.join(root, 'patches'))
      .find(f => f.startsWith('react-native-keyboard-controller+'));
    expect(patch).toBeDefined();
    const text = fs.readFileSync(path.join(root, 'patches', patch as string), 'utf8');
    expect(text).toMatch(/^\+\s*original\.setStyle\(style\)/m);
  });

  it('release builds keep StatusBarModule for the reflection call', () => {
    const rules = fs.readFileSync(path.join(root, 'android/app/proguard-rules.pro'), 'utf8');
    expect(rules).toMatch(/-keep class com\.facebook\.react\.modules\.statusbar\.StatusBarModule/);
  });
});
