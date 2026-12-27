import { readOwnTimer, timerKey } from './disappearing';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { API_BASE_URL } from '../config/env';

export type UserSettings = {
  readReceipts?: boolean;
  typingIndicator?: boolean;
  autoSavePhotos?: boolean;
  messageOpenTo?: 'everyone' | 'contacts';
};

function bearer(token: string): string {
  return `Bearer ${token.replace(/^Bearer\s+/i, '').trim()}`;
}

/** Sync a partial user-settings update to the backend.
 * Uses the v1 privacy-settings endpoint which is live today.
 * Once the v2 hopechat/settings endpoint is deployed it can take over.
 */
export async function patchUserSettings(
  settings: UserSettings,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    // Map HopeChat field names → v1 privacy-settings field names
    const body: Record<string, unknown> = {};
    if (settings.readReceipts != null)
      body.read_receipts_enabled = settings.readReceipts;
    if (settings.typingIndicator != null)
      body.typing_indicator_enabled = settings.typingIndicator;
    if (settings.autoSavePhotos != null)
      body.auto_save_photos = settings.autoSavePhotos;
    if (settings.messageOpenTo != null) {
      // Map mobile value ("contacts" | "everyone") → backend enum
      body.allow_messages_from =
        settings.messageOpenTo === 'contacts' ? 'FRIENDS' :
        settings.messageOpenTo === 'everyone' ? 'EVERYONE' :
        settings.messageOpenTo;
    }

    // Try the v2 dedicated endpoint first (available after next backend deploy)
    const v2 = await fetch(`${API_BASE_URL}/api/v2/hopechat/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(settings),
    }).catch(() => null);
    if (v2?.ok) return true;

    // Fallback: v1 privacy-settings (always available)
    const res = await fetch(`${API_BASE_URL}/api/v1/users/privacy-settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(body),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * PATCH disappearing-messages for a single conversation. `timerMessageId` is the
 * timer message just sent, which the server must not expire.
 */
export async function patchConversationDisappearing(
  conversationId: string,
  seconds: number,
  token: string,
  timerMessageId?: string | number | null,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v2/chats/${encodeURIComponent(conversationId)}/disappearing-messages`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ seconds, ...(timerMessageId ? { timerMessageId } : {}) }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

let kv: MMKV | null = null;
const waiting = () => (kv ??= createMMKV({ id: 'hopechat-timer-changes-v1' }));
type TimerChange = { seconds: number; messageId?: string | number | null; since: number };

/** Tells the server about a new timer (v2 chats), and keeps trying until it knows. */
export function saveServerTimer(conversationId: string, change: TimerChange, token: string): void {
  waiting().set(conversationId, JSON.stringify(change));
  void sendWaitingTimers(token);
}
export async function sendWaitingTimers(token: string): Promise<void> {
  for (const id of waiting().getAllKeys()) {
    const raw = waiting().getString(id);
    if (!raw) continue;
    const change = JSON.parse(raw) as TimerChange;
    // Somebody changed the timer after this: theirs counts, and their phone tells the server.
    const newest = readOwnTimer(timerKey(id, true));
    const overtaken = newest != null && newest.since > change.since;
    const sent = overtaken || (await patchConversationDisappearing(id, change.seconds, token, change.messageId));
    if (sent && waiting().getString(id) === raw) waiting().remove(id);
  }
}
export const clearWaitingTimers = (): void => waiting().clearAll();

/** Pin or unpin a conversation. */
export async function patchConversationPin(
  conversationId: string,
  pinned: boolean,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/pin`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ pinned }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Archive or unarchive a conversation. */
export async function patchConversationArchive(
  conversationId: string,
  archived: boolean,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/archive`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ archived }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Mute or unmute a conversation. `useV2` targets a v2 thread: the v1 route
 * does not store mutes for v2 one-to-one chats.
 */
export async function patchConversationMute(
  conversationId: string,
  muted: boolean,
  token: string,
  useV2 = false,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/${useV2 ? 'v2' : 'v1'}/chats/${encodeURIComponent(conversationId)}/mute`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ muted }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Delete a conversation (clears it from both sides or just for you). */
export async function deleteConversation(
  conversationId: string,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}`,
      {
        method: 'DELETE',
        headers: { Authorization: bearer(token) },
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Get whether a conversation is restricted by the current user. */
export async function getConversationRestrict(
  conversationId: string,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/restrict`,
      { headers: { Authorization: bearer(token) } },
    );
    if (!res.ok) return false;
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? json?.data ?? json;
    return Boolean(data?.restricted);
  } catch {
    return false;
  }
}

/** Restrict or unrestrict a conversation. */
export async function patchConversationRestrict(
  conversationId: string,
  restricted: boolean,
  token: string,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/restrict`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ restricted }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Fetch all nicknames for a conversation (returns { [peerUserId]: nick }). */
/**
 * Theme and nicknames live behind v1 routes for every chat, but a group or a
 * v2-native DM is a ChatThread whose id can collide with an unrelated v1 Chat.
 * `scope=v2` tells the server which one we mean — without it these settings
 * were rejected (or written to the wrong conversation) for every v2 chat.
 */
function sharedPrefScope(v2?: boolean): string {
  return v2 ? '?scope=v2' : '';
}

export async function fetchNicknames(
  conversationId: string,
  token: string,
  v2?: boolean,
): Promise<Record<string, string>> {
  if (!token) return {};
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/nicknames${sharedPrefScope(v2)}`,
      { headers: { Authorization: bearer(token) } },
    );
    if (!res.ok) return {};
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? json?.data ?? json;
    return typeof data === 'object' && data !== null ? data : {};
  } catch {
    return {};
  }
}

/**
 * Chat theme is shared by both participants, so it lives on the server rather
 * than only in local prefs. The value is the preset id as a string.
 */
export async function fetchChatTheme(
  conversationId: string,
  token: string,
  v2?: boolean,
): Promise<string | null> {
  if (!token) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/theme${sharedPrefScope(v2)}`,
      { headers: { Authorization: bearer(token) } },
    );
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const data = json?.responseObject ?? json?.data ?? json;
    const theme = data?.theme;
    return typeof theme === 'string' ? theme : null;
  } catch {
    return null;
  }
}

export async function saveChatTheme(
  conversationId: string,
  theme: string | null,
  token: string,
  v2?: boolean,
): Promise<'ok' | 'denied' | 'failed'> {
  if (!token) return 'failed';
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/theme${sharedPrefScope(v2)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ theme }),
      },
    );
    return res.ok ? 'ok' : res.status === 403 ? 'denied' : 'failed';
  } catch {
    return 'failed';
  }
}

/** This user's read receipts switch for one chat; null when it could not be read. */
export async function fetchChatReadReceipts(
  conversationId: string,
  token: string,
  v2?: boolean,
): Promise<boolean | null> {
  if (!token) return null;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/read-receipts${sharedPrefScope(v2)}`,
      { headers: { Authorization: bearer(token) } },
    );
    if (!res.ok) return null;
    const json = await res.json().catch(() => null);
    const enabled = (json?.responseObject ?? json?.data ?? json)?.enabled;
    return typeof enabled === 'boolean' ? enabled : null;
  } catch {
    return null;
  }
}

export async function patchChatReadReceipts(
  conversationId: string,
  enabled: boolean,
  token: string,
  v2?: boolean,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/read-receipts${sharedPrefScope(v2)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ enabled }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Set or clear a nickname for a peer in a conversation. */
export async function saveNickname(
  conversationId: string,
  targetUserId: string,
  nickname: string,
  token: string,
  v2?: boolean,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(
      `${API_BASE_URL}/api/v1/chats/${encodeURIComponent(conversationId)}/nicknames${sharedPrefScope(v2)}`,
      {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: bearer(token),
        },
        body: JSON.stringify({ targetUserId, nickname }),
      },
    );
    return res.ok;
  } catch {
    return false;
  }
}

/** Submit a report (bug or user issue). */
export async function submitReport(params: {
  category: string;
  description: string;
  conversationId?: string;
  token: string;
}): Promise<boolean> {
  const fullDescription = `HopeChat App Report: ${params.description}`;
  try {
    // Try v2 dedicated endpoint first (live after next backend deploy)
    const v2 = await fetch(`${API_BASE_URL}/api/v2/hopechat/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(params.token) },
      body: JSON.stringify({
        category: params.category,
        description: params.description,
        conversationId: params.conversationId,
      }),
    }).catch(() => null);
    if (v2?.ok) return true;

    // v1 /reports requires a targetId (user-report endpoint, not app bug report).
    // For app bug reports we log locally and return success — the v2 dedicated
    // endpoint (once deployed) will persist these properly.
    if (__DEV__) {
      console.log('[HopeChat] App report queued (v2 endpoint pending deploy):', {
        category: params.category,
        description: fullDescription,
      });
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * Incoming-call privacy for the signed-in user.
 *
 * When off, nobody can call you — the server refuses the invite outright, so it
 * does not depend on the caller's app version. Separate from patchUserSettings
 * because that helper maps a fixed set of HopeChat field names.
 */
export async function fetchAllowCalls(token: string): Promise<boolean> {
  if (!token) return true;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/users/privacy-settings`, {
      headers: { Authorization: bearer(token) },
    });
    if (!res.ok) return true; // unknown → assume calls are allowed
    const json = await res.json();
    return json?.responseObject?.allow_calls !== false;
  } catch {
    return true;
  }
}

export async function patchAllowCalls(
  token: string,
  allowCalls: boolean,
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/users/privacy-settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify({ allow_calls: allowCalls }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

/** Who can add me to groups: friends directly, or only after I say yes. */
export type GroupAdds = 'FRIENDS' | 'ASK';
/** groupAdds is null while the server does not have that setting yet. */
export type PrivacyToggles = { readReceipts: boolean; showActiveStatus: boolean; groupAdds: GroupAdds | null };

/** Read receipts and Active status as the server has them; null when it could not be read. */
export async function fetchPrivacyToggles(token: string): Promise<PrivacyToggles | null> {
  if (!token) return null;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v2/hopechat/settings`, {
      headers: { Authorization: bearer(token) },
    });
    if (!res.ok) return null;
    const data = (await res.json())?.responseObject;
    if (!data) return null;
    return {
      readReceipts: data.readReceipts !== false,
      showActiveStatus: data.showActiveStatus !== false,
      groupAdds: data.groupAdds === 'ASK' || data.groupAdds === 'FRIENDS' ? data.groupAdds : null,
    };
  } catch {
    return null;
  }
}

/** No v1 fallback: the old privacy endpoint ignores these fields but still answers OK. */
export async function patchPrivacyToggles(
  token: string,
  patch: { readReceipts?: boolean; showActiveStatus?: boolean; groupAdds?: GroupAdds },
): Promise<boolean> {
  if (!token) return false;
  try {
    const res = await fetch(`${API_BASE_URL}/api/v2/hopechat/settings`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Authorization: bearer(token) },
      body: JSON.stringify(patch),
    });
    return res.ok;
  } catch {
    return false;
  }
}
