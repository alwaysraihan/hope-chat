const mockPeer = jest.fn();
const mockGroup = jest.fn();
const mockShow = jest.fn();
jest.mock('../invitePeerToHopeChatCall', () => ({ notifyPeerIncomingHopeChatCall: (p: unknown) => mockPeer(p) }));
jest.mock('../groupService', () => ({ notifyGroupCall: (p: unknown) => mockGroup(p) }));
jest.mock('../../components/Toast', () => ({ Toast: { show: (...a: unknown[]) => mockShow(...a) } }));
jest.mock('../../utils/permissions', () => ({ ensureCallPermissions: async () => true }));
jest.mock('../incomingCall/navigateIncomingCall', () => ({ clearCallCancelled: () => undefined }));
import { startCall } from '../startCall';

const base = { token: 't', conversationId: '5', displayName: 'Ana', localUserId: 'me1', peerUserId: 'ana' };
beforeEach(() => jest.clearAllMocks());

it('rings the person, then opens their own room', async () => {
  const navigate = jest.fn();
  mockPeer.mockResolvedValue({ ok: true });
  await startCall({ ...base, navigate, kind: 'video', isGroup: false });
  expect(mockPeer).toHaveBeenCalledWith(expect.objectContaining({ liveKitRoom: 'ana-room-me1', callKind: 'video' }));
  expect(navigate).toHaveBeenCalledWith('VideoCall', expect.objectContaining({ liveKitRoom: 'ana-room-me1', isGroupCall: false }));
});
it('stops when the call is refused', async () => {
  const navigate = jest.fn();
  mockPeer.mockResolvedValue({ ok: false, refused: true, message: 'no' });
  await startCall({ ...base, navigate, kind: 'audio', isGroup: false });
  expect(mockShow).toHaveBeenCalledWith('no', 'error');
  expect(navigate).not.toHaveBeenCalled();
});
it('joins the group call that is already running', async () => {
  const navigate = jest.fn();
  mockGroup.mockResolvedValue({ liveKitRoom: 'call_5_live' });
  await startCall({ ...base, navigate, kind: 'audio', isGroup: true });
  expect(navigate).toHaveBeenCalledWith('AudioCall', expect.objectContaining({ liveKitRoom: 'call_5_live', isGroupCall: true }));
});
