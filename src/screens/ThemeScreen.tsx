import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { Image as ImageIcon, Smile, Sparkles } from 'lucide-react-native';
import { NavHeader, Group, Row, Chip, Button } from '../ui';
import {
  THEME_FILTERS,
  filterThemes,
  getThemeGallery,
  getWallpaperSettings,
  DEFAULT_WALLPAPER,
  type ThemeGroup,
  type WallpaperSettings,
} from '../services/v2/expression';
import { PLAIN_URI, WALLPAPERS, builtInOf, forgetPhoto, keepPhoto, wallpaperById, builtInUri } from '../services/v2/wallpapers';
import { ThemePreviewCard, ThemeTile } from '../components/expression/ThemeParts';
import WallpaperPanel from '../components/expression/WallpaperPanel';
import { getEffectiveAppearance } from '../services/chatPrefs';
import { applyRemoteLook, decodeLook, encodeLook, isPrivateWallpaper, readLook, writeLook, type LookSnapshot } from '../services/chatLook';
import { useGroup } from '../components/group/useGroup';
import { useAppTheme } from '../context/ThemeContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import { fetchChatTheme, saveChatTheme } from '../services/userSettingsService';
import { sendChatInfoLine, themeLineText, wallpaperLineText } from '../services/chatInfoLines';
import { callSocket } from '../services/callSocket';
import { useChats } from '../context/ChatsContext';
import { Toast } from '../components/Toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SCREEN_WIDTH = Dimensions.get('window').width;
// The route is a fit-to-contents formSheet, which collapses flex:1 and hides the header and bottom bar. A fixed height keeps both visible.

const ThemeScreen = ({ navigation, route }: { navigation: any; route?: any }) => {
  const { isDark, colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const conversationId: string | undefined = route?.params?.conversationId;
  const token = useAppSelector(selectAuthToken);
  const myUserId = useAppSelector(selectHopenityProfile)?.userId;
  const asPage = !!useAppSelector(s => s.auth.activePage);
  const { conversations } = useChats();
  const conv = conversationId ? conversations.find(c => c.id === conversationId) : undefined;
  // Groups and v2-native DMs are ChatThreads — see sharedPrefScope.
  const isV2 = !!conv && (!!conv.isGroup || !conv.isV1Chat);
  const isGroup = !!conv?.isGroup;
  const group = useGroup(isGroup ? conversationId! : '');
  // In a group only admins change the look. If the group could not be read, the server decides.
  const locked = isGroup && !group.loading && !!group.info && !group.isAdmin;
  const canEdit = !!conversationId && (!isGroup || (!group.loading && !locked));
  // Set once the user taps a theme, so the on-open server read (which can land
  // a moment later) never reverts the choice they just made.
  const userPickedRef = useRef(false);

  const readTheme = () => (conversationId ? getEffectiveAppearance(conversationId).themePresetId : 0);
  const [selectedTheme, setSelectedTheme] = useState(readTheme);
  const savedLook = () => readLook(conversationId ?? '', readTheme());

  // A per-chat theme is shared with the other participant, so the server is the
  // source of truth: pull it on open and follow live changes from the peer.
  useEffect(() => {
    if (!conversationId || !token) return;
    let cancelled = false;
    fetchChatTheme(conversationId, token, isV2)
      .then(remote => {
        if (cancelled || userPickedRef.current) return;
        if (applyRemoteLook(conversationId, remote)) showSaved();
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [conversationId, token, isV2]);

  useEffect(() => {
    if (!conversationId) return;
    return callSocket.onChatThemeUpdated(({ chatId, theme }) => {
      if (String(chatId) !== String(conversationId)) return;
      applyRemoteLook(conversationId, theme);
      showSaved();
    });
  }, [conversationId]);

  const gallery = useMemo(() => {
    // The default theme follows light and dark, so its preview must too.
    const all = getThemeGallery().map(t => (t.id === 1 ? { ...t, bg: [colors.cardBg], incoming: colors.bubbleIn, incomingText: colors.bubbleTextIn, outgoing: colors.bubbleOut, outgoingText: colors.bubbleTextOut } : t));
    return [...all.filter(t => t.id === 1), ...all.filter(t => t.id !== 1)];
  }, [colors]);
  const [previewId, setPreviewId] = useState(selectedTheme || 1);
  const [filter, setFilter] = useState<'All' | ThemeGroup>('All');
  const [undo, setUndo] = useState<{ label: string } | null>(null);
  const [mode, setMode] = useState<'gallery' | 'wallpaper'>('gallery');
  const [wp, setWp] = useState<WallpaperSettings>(() => getWallpaperSettings(conversationId));
  const [wpUri, setWpUri] = useState(() => (conversationId ? savedLook().wallpaperUri ?? '' : ''));
  const showSaved = () => {
    const l = savedLook();
    setSelectedTheme(l.themeId);
    setPreviewId(l.themeId);
    setWp(l.settings);
    setWpUri(l.wallpaperUri ?? '');
  };
  const shown = gallery.find(t => t.id === previewId) ?? gallery[0];
  const current = gallery.find(t => t.id === selectedTheme) ?? gallery[0];
  const tileW = (SCREEN_WIDTH - 28 - 20) / 3;

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => { setUndo(null); settleRef.current(); }, 6000);
    return () => clearTimeout(t);
  }, [undo]);

  // Preview what the chat will show: some wallpapers have a night version of their own.
  const art = builtInOf(wpUri);
  const night = isDark ? wallpaperById(art?.night) : null;
  const previewUri = mode === 'wallpaper' ? (night ? builtInUri(night.id) : wpUri.trim() || null) : null;
  const darkArt = !wp.color && (!!night || !!art?.dark);

  // While Undo is showing: the look to go back to, and the lines to post once the change stands. A change
  // taken back is never announced, and a replaced photo is deleted only when it can no longer return.
  const pendingRef = useRef<{ before: LookSnapshot; theme?: string; wallpaper?: string } | null>(null);
  // Saves run one after another, so the last choice is the one that stays on the server.
  const savingRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const settle = () => {
    const p = pendingRef.current;
    pendingRef.current = null;
    if (!p || !conversationId) return;
    void savingRef.current.then(saved => {
      if (!saved) return;
      const now = savedLook();
      if (p.before.wallpaperUri !== now.wallpaperUri) void forgetPhoto(p.before.wallpaperUri);
      // Acting as a page: the line would come from the person's own account.
      if (asPage || encodeLook(p.before) === encodeLook(now)) return;
      void (async () => {
        for (const text of [p.theme, p.wallpaper]) if (text) await sendChatInfoLine(conv, text, token, myUserId);
      })();
    });
  };
  // The latest one, so leaving the screen posts with current values.
  const settleRef = useRef(settle);
  settleRef.current = settle;
  useEffect(() => () => settleRef.current(), []);

  /** Shows a look at once and saves it for everyone; goes back to `fallback` when the server says no. */
  const put = (next: LookSnapshot, fallback: LookSnapshot) => {
    if (!conversationId) return;
    userPickedRef.current = true;
    writeLook(conversationId, next);
    showSaved();
    if (next.shared === undefined || next.shared === fallback.shared) return;
    const value = next.shared;
    savingRef.current = savingRef.current.then(async () => {
      const res = token ? await saveChatTheme(conversationId, value, token, isV2) : 'failed';
      if (res === 'ok') return true;
      pendingRef.current = null;
      setUndo(null);
      writeLook(conversationId, fallback);
      showSaved();
      Toast.error(res === 'denied' ? 'Only group admins can change this.' : 'Could not save. Check your connection and try again.');
      return false;
    });
  };
  const change = (next: Omit<LookSnapshot, 'shared'>, lines: { theme?: string; wallpaper?: string }, what: 'Theme' | 'Wallpaper') => {
    const now = savedLook();
    const mine = isPrivateWallpaper(next.wallpaperUri);
    pendingRef.current = { before: pendingRef.current?.before ?? now, ...lines };
    put({ ...next, shared: mine ? now.shared : encodeLook(next) }, now);
    setUndo({ label: mine ? 'Wallpaper set on this phone only' : `${what} set for ${isGroup ? 'everyone in the group' : 'both of you'}` });
  };
  const applyTheme = () => {
    // One look at a time: a new theme brings its own picture.
    change({ themeId: previewId, wallpaperUri: null, settings: { ...DEFAULT_WALLPAPER } }, { theme: themeLineText(shown.name) }, 'Theme');
  };
  const doUndo = () => {
    const p = pendingRef.current;
    pendingRef.current = null;
    setUndo(null);
    if (!p) return;
    const now = savedLook();
    if (now.wallpaperUri !== p.before.wallpaperUri) void forgetPhoto(now.wallpaperUri);
    // A chat that had nothing shared yet still has to be put back for the other side.
    put(now.shared !== p.before.shared && p.before.shared === undefined ? { ...p.before, shared: encodeLook(p.before) } : p.before, now);
  };
  const saveWallpaper = async () => {
    const now = savedLook();
    let next: string | null = wpUri.trim() || null;
    // Already plain without it, so there is nothing to override.
    if (next === PLAIN_URI && selectedTheme === 1) next = null;
    try {
      if (next && next !== now.wallpaperUri && isPrivateWallpaper(next)) next = await keepPhoto(next);
    } catch {
      Toast.error('Could not save that photo. Try another one.');
      return;
    }
    setMode('gallery');
    const same = next === now.wallpaperUri && wp.color === now.settings.color;
    const name = wp.color ? 'a solid colour' : next ? builtInOf(next)?.name ?? 'Default' : 'Default';
    const line = same ? pendingRef.current?.wallpaper : isPrivateWallpaper(next) ? undefined : wallpaperLineText(name);
    change({ themeId: selectedTheme, wallpaperUri: next, settings: wp }, { theme: pendingRef.current?.theme, wallpaper: line }, 'Wallpaper');
  };
  const removeWallpaper = () => {
    const now = savedLook();
    const shared = isPrivateWallpaper(now.wallpaperUri) ? decodeLook(now.shared) : null;
    setMode('gallery');
    // Taking away your own photo brings back what the chat shares.
    if (isPrivateWallpaper(now.wallpaperUri)) {
      const back = shared ?? { themeId: selectedTheme, wallpaperUri: null, settings: { ...DEFAULT_WALLPAPER } };
      pendingRef.current = { ...pendingRef.current, before: pendingRef.current?.before ?? now };
      put({ ...back, shared: now.shared }, now);
      setUndo({ label: 'Your photo was removed' });
      return;
    }
    change({ themeId: selectedTheme, wallpaperUri: null, settings: { ...DEFAULT_WALLPAPER } }, { theme: pendingRef.current?.theme, wallpaper: wallpaperLineText(null) }, 'Wallpaper');
  };
  const own = conversationId ? savedLook() : null;

  const preview = <ThemePreviewCard theme={mode === 'wallpaper' ? (wpUri === PLAIN_URI && !wp.color ? gallery[0] : darkArt ? { ...current, incoming: '#23232C', incomingText: '#F4F4F6' } : current) : shown} wallpaperUri={previewUri} wallpaperColor={mode === 'wallpaper' ? wp.color : null} dim={mode === 'wallpaper' && (wpUri.trim() || wp.color) ? wp.dim + (isDark && !darkArt ? wp.darkDim : 0) : 0} blur={mode === 'wallpaper' ? wp.blur : 0} />;

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title={mode === 'wallpaper' ? 'Wallpaper' : 'Chat theme'} onBack={() => (mode === 'wallpaper' ? setMode('gallery') : navigation?.goBack?.())} />
      {mode === 'wallpaper' ? <View style={{ marginTop: 6, marginBottom: 12 }}>{preview}</View> : null}
      <ScrollView key={mode} contentContainerStyle={{ paddingBottom: 140 }}>
        {mode === 'gallery' ? <View style={{ marginTop: 6, marginBottom: 10 }}>
          {preview}
            <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>{shown.name}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13.5 }}>{shown.description}</Text>
            </View>
        </View> : null}
        {mode === 'wallpaper' ? (
          <WallpaperPanel uri={wpUri} settings={wp} onChange={n => { setWpUri(n.uri); setWp(n.settings); }} onRemove={own?.wallpaperUri || own?.settings.color ? removeWallpaper : undefined} plainNow={selectedTheme === 1} />
        ) : (
          <>
            {canEdit ? <Group style={{ marginBottom: 14 }}>
              <Row first icon={<ImageIcon size={18} color="#FFFFFF" />} iconBg="#1A8F66" title="Wallpaper" subtitle={`${WALLPAPERS.length} designs, your photo or a colour`} onPress={() => setMode('wallpaper')} />
            </Group> : null}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8, paddingBottom: 12 }}>
              {THEME_FILTERS.filter(f => f === 'All' || gallery.some(t => t.group === f || (f === 'Animated' && t.animated))).map(f => (
                <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />
              ))}
            </ScrollView>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, paddingHorizontal: 14 }}>
              {(filter === 'Animated' ? gallery.filter(t => t.animated) : filterThemes(gallery, filter)).map(t => (
                <ThemeTile key={t.id} theme={t} width={tileW} active={t.id === previewId} onPress={() => setPreviewId(t.id)} />
              ))}
            </View>
            <View style={{ marginTop: 14 }}>
              <Group>
                <Row first icon={<Sparkles size={18} color="#0E0F14" />} iconBg="#FF9F0A" title="Word effects" subtitle="Birthday, Eid and more" onPress={() => navigation?.navigate?.('WordEffects')} />
                <Row icon={<Smile size={18} color="#0E0F14" />} iconBg="#FFC83D" title="Quick reactions" subtitle="Choose your six" onPress={() => navigation?.navigate?.('Reactions', { conversationId })} />
              </Group>
              <Text style={{ color: colors.textSecondary, fontSize: 13, paddingHorizontal: 20, paddingTop: 10 }}>{!conversationId ? 'Themes are set for one chat at a time. Open a chat, tap its name, then Theme.' : locked ? 'Only group admins can change the theme and wallpaper.' : isGroup ? 'Everyone in the group sees the theme and wallpaper. Your own photo stays on this phone.' : 'You both see the theme and wallpaper, in this chat only. Your own photo stays on this phone.'}</Text>
            </View>
          </>
        )}
      </ScrollView>
      {mode === 'gallery' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: Math.max(insets.bottom, 12) + 16, backgroundColor: colors.cardBg, borderTopWidth: 0.5, borderTopColor: colors.hairline }}>
          {undo ? (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: 8, gap: 8 }}>
              <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 14.5, fontWeight: '600' }}>{undo.label}</Text>
              <Pressable onPress={doUndo} accessibilityRole="button" accessibilityLabel="Undo change" style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ color: colors.primaryStrong, fontWeight: '700', fontSize: 15 }}>Undo</Text>
              </Pressable>
            </View>
          ) : null}
          <Button title={!conversationId ? 'Open a chat to use a theme' : locked ? 'Only admins can change this' : previewId === selectedTheme ? 'Current theme' : 'Use this theme'} disabled={!canEdit || previewId === selectedTheme} onPress={applyTheme} />
        </View>
      ) : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: Math.max(insets.bottom, 12) + 16, backgroundColor: colors.cardBg, borderTopWidth: 0.5, borderTopColor: colors.hairline }}>
          <Button title="Set wallpaper" disabled={!wpUri.trim() && !wp.color} onPress={() => void saveWallpaper()} />
        </View>
      )}
    </View>
  );
};

export default ThemeScreen;
