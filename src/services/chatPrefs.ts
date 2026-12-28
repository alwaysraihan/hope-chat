import { serverAllowsE2ee } from './appConfig';
import { chatReceiptsKey } from './chatReceipts';
import { createMMKV, type MMKV } from 'react-native-mmkv';
import { DeviceEventEmitter } from 'react-native';
import { syncNotificationMuted } from './notifications/notificationShared';

let _prefs: MMKV | null = null;
function prefs(): MMKV {
  if (!_prefs) _prefs = createMMKV({ id: 'hopechat-chat-prefs-v1' });
  return _prefs;
}

const K_E2EE = 'e2ee_enabled_v1';
const K_DIS_GLOBAL = 'disappear_global_sec_v1';
const K_APPEARANCE = 'chat_appearance_v1';
const K_LANG = 'ui_language_v1';
const K_AUTO_LOGIN_ACKED = 'auto_login_acked_v1';
const K_READ_RECEIPTS = 'read_receipts_v1';
const K_TYPING_INDICATOR = 'typing_indicator_v1';
const K_AUTO_SAVE_PHOTOS = 'auto_save_photos_v1';
const K_MSG_OPEN_TO = 'message_open_to_v1';
const K_DARK_MODE = 'dark_mode_v1';
const K_NOTIF_PREFS = 'notif_prefs_v1';
const K_WORD_EFFECTS = 'word_effects_v1';

// ─── Read Receipts ─────────────────────────────────────────────────────────────
export function getReadReceipts(): boolean {
  if (!prefs().contains(K_READ_RECEIPTS)) return true;
  return prefs().getBoolean(K_READ_RECEIPTS) !== false;
}
export function setReadReceipts(v: boolean): void {
  prefs().set(K_READ_RECEIPTS, v);
}

// Per-chat switch: a local copy of the server's value (on unless turned off).
export function areChatReceiptsOn(conversationId: string, v2: boolean): boolean {
  return prefs().getBoolean(chatReceiptsKey(conversationId, v2)) !== true;
}
export function setChatReceiptsOn(conversationId: string, v2: boolean, on: boolean): void {
  const k = chatReceiptsKey(conversationId, v2);
  if (on) prefs().remove(k);
  else prefs().set(k, true);
}

// ─── Typing Indicator ──────────────────────────────────────────────────────────
export function getTypingIndicator(): boolean {
  if (!prefs().contains(K_TYPING_INDICATOR)) return true;
  return prefs().getBoolean(K_TYPING_INDICATOR) !== false;
}
export function setTypingIndicator(v: boolean): void {
  prefs().set(K_TYPING_INDICATOR, v);
}

// ─── Auto Save Photos ──────────────────────────────────────────────────────────
export function getAutoSavePhotos(): boolean {
  return prefs().getBoolean(K_AUTO_SAVE_PHOTOS) === true;
}
export function setAutoSavePhotos(v: boolean): void {
  prefs().set(K_AUTO_SAVE_PHOTOS, v);
}

// ─── Message Permissions ───────────────────────────────────────────────────────
export type MessageOpenTo = 'everyone' | 'contacts';
export function getMessageOpenTo(): MessageOpenTo {
  const v = prefs().getString(K_MSG_OPEN_TO);
  return v === 'contacts' ? 'contacts' : 'everyone';
}
export function setMessageOpenTo(v: MessageOpenTo): void {
  prefs().set(K_MSG_OPEN_TO, v);
}

// ─── Dark Mode ─────────────────────────────────────────────────────────────────
export function getDarkMode(): boolean {
  return prefs().getBoolean(K_DARK_MODE) === true;
}
/** True if the user has explicitly chosen a dark-mode preference (vs following system). */
export function isDarkModeExplicitlySet(): boolean {
  return prefs().contains(K_DARK_MODE);
}
export function setDarkMode(v: boolean): void {
  prefs().set(K_DARK_MODE, v);
}

/**
 * Set when the user taps "Continue as {name}" for the first time.
 * Allows subsequent cold-starts to skip the login screen entirely.
 * Cleared on logout so the confirmation is required again.
 */
export function isAutoLoginAcked(): boolean {
  return prefs().getBoolean(K_AUTO_LOGIN_ACKED) === true;
}
/** Signed in by following Hopenity's session on this phone. */
export function markAutoLoginAcked(): void {
  prefs().set(K_AUTO_LOGIN_ACKED, true);
  prefs().remove(K_OWN_ACCOUNT);
}
export function clearAutoLoginAck(): void {
  prefs().remove(K_AUTO_LOGIN_ACKED);
  prefs().remove(K_OWN_ACCOUNT);
}

/**
 * The account chosen in HopeChat itself (email login, or a saved account that is not Hopenity's current one).
 * While set, Hopenity's session on this phone must not replace it.
 */
const K_OWN_ACCOUNT = 'auth.ownAccount';
export function getOwnAccount(): string {
  return prefs().getString(K_OWN_ACCOUNT) ?? '';
}
export function setOwnAccount(userId: string): void {
  if (!userId || userId === 'me') return;
  prefs().set(K_OWN_ACCOUNT, userId);
}
export function clearOwnAccount(): void {
  prefs().remove(K_OWN_ACCOUNT);
}

export type AppLanguage = 'en' | 'bn';

export function getAppLanguage(): AppLanguage {
  const v = prefs().getString(K_LANG);
  return v === 'bn' ? 'bn' : 'en';
}

export function setAppLanguage(lang: AppLanguage): void {
  prefs().set(K_LANG, lang);
}

export const DEFAULT_REACTION_PALETTE = [
  '❤️',
  '😂',
  '😮',
  '😢',
  '👍',
  '🔥',
];

export type ChatAppearance = {
  themePresetId: number;
  wallpaperUri: string | null;
  accentHex: string | null;
  reactionEmojiPalette: string[];
  /** Emoji the composer's one-tap "like" button sends (Messenger's quick reaction). */
  quickReaction?: string;
};

export const DEFAULT_QUICK_REACTION = '👍';

/**
 * Fired whenever a chat's appearance (theme, wallpaper, reactions) changes, so
 * an open thread can re-read it. Without this the long-press palette and the
 * quick-reaction button kept showing the old emoji until the chat was reopened.
 */
export const APPEARANCE_CHANGED_EVENT = 'hopechat:appearance_changed';

const defaultAppearance = (): ChatAppearance => ({
  themePresetId: 1,
  wallpaperUri: null,
  accentHex: null,
  reactionEmojiPalette: [...DEFAULT_REACTION_PALETTE],
});

export function isE2eeEnabled(): boolean {
  if (!prefs().contains(K_E2EE)) return true;
  return prefs().getBoolean(K_E2EE) !== false;
}

/**
 * Encrypt what we send: the person's own setting AND the server's switch
 * (admin can turn encryption off for everyone while a problem is fixed).
 */
export function shouldEncryptOutgoingMessages(): boolean {
  return isE2eeEnabled() && serverAllowsE2ee();
}

export function setE2eeEnabled(v: boolean): void {
  prefs().set(K_E2EE, v);
}

function disappearKey(conversationId: string): string {
  return `disappear_sec_${conversationId}`;
}

export function getEffectiveDisappearingTtlSec(
  conversationId: string | undefined,
): number {
  if (!conversationId) {
    return Math.max(0, prefs().getNumber(K_DIS_GLOBAL) ?? 0);
  }
  if (prefs().contains(disappearKey(conversationId))) {
    return Math.max(0, prefs().getNumber(disappearKey(conversationId)) ?? 0);
  }
  return Math.max(0, prefs().getNumber(K_DIS_GLOBAL) ?? 0);
}

export function setDisappearingGlobal(seconds: number): void {
  prefs().set(K_DIS_GLOBAL, Math.max(0, seconds));
  // Messages sent before the default was turned on stay.
  prefs().set(`${K_DIS_GLOBAL}_since`, Date.now());
}

/**
 * The timer from this phone's own settings, for chats with no synced timer
 * message: the old per-chat setting, else the global default. Settings saved
 * before `since` existed apply as they always did (since 0).
 */
export function legacyDisappearingTimer(
  conversationId: string | undefined,
): { seconds: number; since: number } | null {
  if (conversationId && prefs().contains(disappearKey(conversationId))) {
    const seconds = Math.max(0, prefs().getNumber(disappearKey(conversationId)) ?? 0);
    return seconds > 0 ? { seconds, since: 0 } : null;
  }
  const seconds = Math.max(0, prefs().getNumber(K_DIS_GLOBAL) ?? 0);
  if (seconds <= 0) return null;
  return { seconds, since: prefs().getNumber(`${K_DIS_GLOBAL}_since`) ?? 0 };
}

export function getDisappearingGlobalSeconds(): number {
  return Math.max(0, prefs().getNumber(K_DIS_GLOBAL) ?? 0);
}

export function getDisappearingOverrideSeconds(
  conversationId: string,
): number | undefined {
  const k = disappearKey(conversationId);
  if (!prefs().contains(k)) return undefined;
  return Math.max(0, prefs().getNumber(k) ?? 0);
}

export function setDisappearingForConversation(
  conversationId: string,
  seconds: number,
): void {
  const k = disappearKey(conversationId);
  if (seconds <= 0) prefs().remove(k);
  else prefs().set(k, seconds);
}

export function initialDisappearingTtlSec(
  conversationId: string | undefined,
): number {
  if (conversationId) {
    const o = getDisappearingOverrideSeconds(conversationId);
    if (o !== undefined) return o;
  }
  return getDisappearingGlobalSeconds();
}

export function getChatAppearance(): ChatAppearance {
  try {
    const raw = prefs().getString(K_APPEARANCE);
    if (!raw) return defaultAppearance();
    const j = JSON.parse(raw) as Partial<ChatAppearance>;
    return {
      ...defaultAppearance(),
      ...j,
      reactionEmojiPalette: Array.isArray(j.reactionEmojiPalette)
        ? j.reactionEmojiPalette.slice(0, 12)
        : defaultAppearance().reactionEmojiPalette,
    };
  } catch {
    return defaultAppearance();
  }
}

export function setChatAppearance(patch: Partial<ChatAppearance>): void {
  const next = { ...getChatAppearance(), ...patch };
  prefs().set(K_APPEARANCE, JSON.stringify(next));
  DeviceEventEmitter.emit(APPEARANCE_CHANGED_EVENT, { conversationId: null });
}

export function getReactionPalette(): string[] {
  return getChatAppearance().reactionEmojiPalette.length > 0
    ? getChatAppearance().reactionEmojiPalette
    : DEFAULT_REACTION_PALETTE;
}

// ─── Muted conversations (client-side cache of server state) ──────────────────

const K_MUTED_IDS = 'muted_conversation_ids_v1';

export function getMutedConversationIds(): string[] {
  try {
    const raw = prefs().getString(K_MUTED_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function setMutedConversation(id: string, muted: boolean): void {
  const current = getMutedConversationIds();
  const next = muted
    ? Array.from(new Set([...current, id]))
    : current.filter(x => x !== id);
  prefs().set(K_MUTED_IDS, JSON.stringify(next));
  // Let the iOS notification extension know (it cannot read MMKV).
  void syncNotificationMuted(next).catch(() => undefined);
}

export function isConversationMuted(id: string): boolean {
  return getMutedConversationIds().includes(id);
}

// ─── Pinned conversations (client-side — backend pin endpoint is not yet live) ─

const K_PINNED_IDS = 'pinned_conversation_ids_v1';

export function getPinnedConversationIds(): string[] {
  try {
    const raw = prefs().getString(K_PINNED_IDS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as string[]) : [];
  } catch {
    return [];
  }
}

export function setPinnedConversation(id: string, pinned: boolean): void {
  const current = getPinnedConversationIds();
  const next = pinned
    ? Array.from(new Set([...current, id]))
    : current.filter(x => x !== id);
  prefs().set(K_PINNED_IDS, JSON.stringify(next));
}

export function isConversationPinned(id: string): boolean {
  return getPinnedConversationIds().includes(id);
}

// ─── Per-conversation appearance ──────────────────────────────────────────────
// Stored separately from the global appearance so each chat can have its own
// theme preset, wallpaper, and reaction palette without affecting other chats.

function convAppearanceKey(conversationId: string): string {
  return `conv_appearance_${conversationId}`;
}

export type ConvAppearance = {
  /** The shared look last taken from or sent to the server (see chatLook.ts). */
  sharedLook?: string;
  /** The quick reactions both people share, as last taken from or sent to the server. */
  sharedQuick?: string;
  themePresetId?: number;
  wallpaperUri?: string | null;
  reactionEmojiPalette?: string[];
  quickReaction?: string;
};

export function getConvAppearance(conversationId: string): ConvAppearance {
  try {
    const raw = prefs().getString(convAppearanceKey(conversationId));
    if (!raw) return {};
    return JSON.parse(raw) as ConvAppearance;
  } catch {
    return {};
  }
}

export function setConvAppearance(
  conversationId: string,
  patch: Partial<ConvAppearance>,
): void {
  const next = { ...getConvAppearance(conversationId), ...patch };
  prefs().set(convAppearanceKey(conversationId), JSON.stringify(next));
  DeviceEventEmitter.emit(APPEARANCE_CHANGED_EVENT, { conversationId });
}

/** Effective appearance for a conversation: per-conv overrides global fallback. */
export function getEffectiveAppearance(conversationId: string | undefined): ChatAppearance {
  const global = getChatAppearance();
  if (!conversationId) return global;
  const conv = getConvAppearance(conversationId);
  return {
    themePresetId: conv.themePresetId ?? global.themePresetId,
    wallpaperUri: conv.wallpaperUri !== undefined ? conv.wallpaperUri : global.wallpaperUri,
    accentHex: global.accentHex,
    reactionEmojiPalette:
      conv.reactionEmojiPalette && conv.reactionEmojiPalette.length > 0
        ? conv.reactionEmojiPalette
        : global.reactionEmojiPalette,
  };
}

export function getEffectiveReactionPalette(conversationId: string | undefined): string[] {
  const palette = getEffectiveAppearance(conversationId).reactionEmojiPalette;
  return palette.length > 0 ? palette : DEFAULT_REACTION_PALETTE;
}

/** True when THIS chat has its own palette (set in its Quick reactions screen). */
export function hasConvReactionPalette(conversationId: string | undefined): boolean {
  if (!conversationId) return false;
  const p = getConvAppearance(conversationId).reactionEmojiPalette;
  return !!p && p.length > 0;
}

/** The composer's one-tap reaction: this chat's choice, else the global one, else 👍. */
export function getEffectiveQuickReaction(conversationId: string | undefined): string {
  const conv = conversationId ? getConvAppearance(conversationId).quickReaction : undefined;
  return conv || getChatAppearance().quickReaction || DEFAULT_QUICK_REACTION;
}

// ─── Notification preferences ──────────────────────────────────────────────────

export type NotifPrefs = {
  enabled: boolean;
  messages: boolean;
  reactions: boolean;
  calls: boolean;
};

const DEFAULT_NOTIF_PREFS: NotifPrefs = {
  enabled: true,
  messages: true,
  reactions: true,
  calls: true,
};

export function getNotifPrefs(): NotifPrefs {
  try {
    const raw = prefs().getString(K_NOTIF_PREFS);
    if (!raw) return { ...DEFAULT_NOTIF_PREFS };
    return { ...DEFAULT_NOTIF_PREFS, ...(JSON.parse(raw) as Partial<NotifPrefs>) };
  } catch {
    return { ...DEFAULT_NOTIF_PREFS };
  }
}

export function setNotifPrefs(patch: Partial<NotifPrefs>): void {
  prefs().set(K_NOTIF_PREFS, JSON.stringify({ ...getNotifPrefs(), ...patch }));
}

// ─── Word effects ──────────────────────────────────────────────────────────────

export type WordEffect = { word: string; emoji: string };

export function getWordEffects(): WordEffect[] {
  try {
    const raw = prefs().getString(K_WORD_EFFECTS);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function setWordEffects(effects: WordEffect[]): void {
  prefs().set(K_WORD_EFFECTS, JSON.stringify(effects));
}

export function addWordEffect(effect: WordEffect): void {
  const existing = getWordEffects().filter(
    e => e.word.toLowerCase() !== effect.word.toLowerCase(),
  );
  setWordEffects([...existing, effect]);
}

export function removeWordEffect(word: string): void {
  setWordEffects(getWordEffects().filter(
    e => e.word.toLowerCase() !== word.toLowerCase(),
  ));
}

/**
 * Returns the effect for the first configured word present in `text`.
 *
 * Matching is whole-word (and whole-phrase), so an effect on "love" fires for
 * "love you" but not for "lovely" or "glove".
 */
export function matchWordEffect(text: string): WordEffect | null {
  const trimmed = (text ?? '').trim();
  if (!trimmed) return null;
  const effects = getWordEffects();
  if (effects.length === 0) return null;
  const lower = trimmed.toLowerCase();
  return (
    effects.find(e => {
      const word = e.word.trim().toLowerCase();
      if (!word) return false;
      const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      // \b doesn't work for emoji / non-Latin words, so bound on
      // start-or-non-letter instead.
      const pattern = new RegExp(
        `(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`,
        'u',
      );
      return pattern.test(lower);
    }) ?? null
  );
}
