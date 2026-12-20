/**
 * Lets the message long-press menu (Reaction.tsx, one per row) reach sheets that live once in
 * the thread screen (pin sheet, "More" sheet) without threading props through the list.
 */
export type MessageTarget = { messageId: string; text: string; senderName: string; isOwn: boolean };
type Handlers = { onPin?: (m: MessageTarget) => void; onMore?: (m: MessageTarget) => void };

let handlers: Handlers = {};
export function setMessageActionHandlers(h: Handlers | null): void {
  handlers = h ?? {};
}
export function getMessageActionHandlers(): Handlers {
  return handlers;
}
