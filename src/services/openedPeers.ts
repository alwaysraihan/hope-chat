/**
 * Who a chat opened from a story, a search or a member list is with. Such a chat joins the chat list only with its first
 * message, and until then the chat screen had no idea who the other person was: no profile, no call, no encryption.
 */
export type OpenedPeer = { userId: string; name?: string; isV1Chat: boolean };

const peers = new Map<string, OpenedPeer>();

export function rememberOpenedPeer(chatId: string, peer: OpenedPeer): void {
  if (peers.size > 200) peers.clear();
  peers.set(String(chatId), peer);
}
export const openedPeer = (chatId: string): OpenedPeer | undefined => peers.get(String(chatId));
/** Another account signs in: its chats have other people in them. */
export const forgetOpenedPeers = (): void => peers.clear();
