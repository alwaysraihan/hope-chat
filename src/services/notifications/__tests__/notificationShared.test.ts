jest.mock('react-native-fs', () => ({}));
import { buildNseSharedPayload, shouldSilenceNotification } from '../notificationShared';

describe('NSE shared payload', () => {
  it('is backwards compatible and carries muted ids (deduped, trimmed)', () => {
    expect(buildNseSharedPayload('7')).toEqual({ v: 1, userId: '7', previews: false, muted: [] });
    expect(buildNseSharedPayload('7', true, ['a', ' a ', '', 'b'])).toEqual({
      v: 1, userId: '7', previews: true, muted: ['a', 'b'],
    });
  });
});

describe('shouldSilenceNotification', () => {
  it('silences message pushes for muted chats only', () => {
    expect(shouldSilenceNotification('MESSAGE', 'c1', ['c1'])).toBe(true);
    expect(shouldSilenceNotification('message', 'c1', ['c1'])).toBe(true);
    expect(shouldSilenceNotification('MESSAGE', 'c2', ['c1'])).toBe(false);
    expect(shouldSilenceNotification('MESSAGE', '', ['c1'])).toBe(false);
  });
  it('never silences calls or donation requests', () => {
    expect(shouldSilenceNotification('CALL', 'c1', ['c1'])).toBe(false);
    expect(shouldSilenceNotification('DONATION_REQUEST', 'c1', ['c1'])).toBe(false);
  });
});
