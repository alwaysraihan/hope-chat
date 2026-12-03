/**
 * The চিঠি screen tells the list what changed: { id, removed }, { id, opened } or { id, gift: { status } }.
 * Its own module so neither screen imports the other (that import was undefined at load time).
 */
export const CHITHI_CHANGED_EVENT = 'hopechat:chithi_changed';
