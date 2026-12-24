// @ts-nocheck -- reads source files with node modules the app has no types for
import fs from 'fs';
import path from 'path';

// A cold start (phone restart, app update, force stop) only restores the session when
// isAutoLoginAcked() is true (AuthBootstrap). Signing in with email or phone never set it, so those
// users were sent back to the sign-in screen after every update. Both password paths must set it.
const screens = ['src/screens/EmailLoginScreen.tsx', 'src/screens/DeviceApprovalWaitScreen.tsx'];

describe('email / phone sign-in survives a restart', () => {
  it.each(screens)('%s marks auto-login confirmed when it saves the session', file => {
    const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
    const saved = src.indexOf('persistHopenityUser(blob)');
    const acked = src.indexOf('markAutoLoginAcked()');
    expect(saved).toBeGreaterThan(-1);
    expect(acked).toBeGreaterThan(saved);
  });
});
