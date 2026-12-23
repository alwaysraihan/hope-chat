import { detectPreset, presetRights, rightsSummary, roleOf, muteLabel, slowLabel, inviteSummary, DEFAULT_RIGHTS } from '../src/services/v2/groupAdmin';
import { activePins, nextPinIndex, expiryLabel, type Pin } from '../src/services/v2/pinnedMessages';
import { normalizeGroupInfo } from '../src/services/groupService';

describe('groupAdmin helpers', () => {
  it('roles', () => {
    expect(roleOf('a', 'a', true)).toBe('OWNER');
    expect(roleOf('b', 'a', true)).toBe('ADMIN');
    expect(roleOf('c', 'a', false)).toBe('MEMBER');
  });
  it('reads the names the server really uses, so the creator is the owner and the photo shows', () => {
    const g = normalizeGroupInfo({ id: 7, groupName: 'G', groupPhotoUrl: 'https://x/p.webp', createdByUserId: 'a', members: [{ userId: 'a', isAdmin: true }] });
    expect(g).toMatchObject({ id: '7', name: 'G', photoUrl: 'https://x/p.webp', createdBy: 'a' });
    expect(roleOf('a', g.createdBy, true)).toBe('OWNER');
  });
  it('presets round trip; defaults are custom', () => {
    expect(detectPreset(presetRights('Helper'))).toBe('Helper');
    expect(detectPreset(presetRights('Moderator'))).toBe('Moderator');
    expect(presetRights('Moderator').ban).toBe(false);
    expect(DEFAULT_RIGHTS.deleteOthers).toBe(false);
    expect(rightsSummary(presetRights('Moderator'))).toBe('5 of 6 rights');
  });
  it('labels', () => {
    expect(muteLabel(null)).toBeNull();
    expect(muteLabel(1000, 2000)).toBeNull();
    expect(muteLabel(Infinity)).toBe('Muted until unmuted');
    expect(muteLabel(24 * 3600e3 + 1, 0)).toBe('Muted for 2 days');
    expect(slowLabel(0)).toBe('Off');
    expect(slowLabel(60)).toBe('1 minute');
    expect(slowLabel(300)).toBe('5 minutes');
    expect(inviteSummary({ expiresDays: 7, maxUses: 50 })).toContain('7 days or 50 people');
    expect(inviteSummary({ expiresDays: null, maxUses: null })).toContain('never expires');
  });
});
describe('pins', () => {
  const p = (id: string, createdAt: number, expiresAt: number | null): Pin => ({ messageId: id, text: id, senderName: 's', pinnedByName: 'p', scope: 'EVERYONE', createdAt, expiresAt });
  it('drops expired, newest first', () => {
    expect(activePins([p('a', 1, null), p('b', 2, 50), p('c', 3, 500)], 100).map(x => x.messageId)).toEqual(['c', 'a']);
  });
  it('cycles banner index', () => {
    expect(nextPinIndex(0, 1)).toBe(0);
    expect(nextPinIndex(2, 3)).toBe(0);
  });
  it('expiry label', () => {
    expect(expiryLabel(null)).toBe('forever');
    expect(expiryLabel(1000 + 3 * 3600e3, 1000)).toBe('expires in 3 hours');
  });
});
