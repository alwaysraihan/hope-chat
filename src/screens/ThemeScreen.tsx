import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { Directions, Gesture, GestureDetector } from 'react-native-gesture-handler';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { CheckCircle2, Image as ImageIcon, Smile, Sparkles, type LucideIcon } from 'lucide-react-native';
import { Button, Chip, IconTile, Press, haptic } from '../ui';
import { ScreenBars } from '../ui/ScreenBars';
import {
  THEME_FILTERS,
  filterThemes,
  getThemeGallery,
  getWallpaperSettings,
  DEFAULT_WALLPAPER,
  type ScreenEffect,
  type ThemeGroup,
  type WallpaperSettings,
} from '../services/v2/expression';
import { PLAIN_URI, builtInOf, forgetPhoto, keepPhoto } from '../services/v2/wallpapers';
import { DesignStrip, FadingBackdrop, SampleChat, StagePanel, StageTop, ThemePager, viewLook, type StripItem } from '../components/expression/ThemeParts';
import WallpaperPanel, { nextDesign } from '../components/expression/WallpaperPanel';
import LookConfirmSheet, { type LookChange } from '../components/expression/LookConfirmSheet';
import EffectPlayer from '../components/expression/EffectPlayer';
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

const ThemeScreen = ({ navigation, route }: { navigation: any; route?: any }) => {
  const { isDark, colors } = useAppTheme();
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
    const all = getThemeGallery();
    const order = THEME_FILTERS.slice(1).filter(g => g !== 'Classic');
    const classic = all.filter(t => t.group === 'Classic');
    // The default first, then the festivals and the rest by group.
    return [...classic.slice(0, 1), ...order.flatMap(g => all.filter(t => t.group === g)), ...classic.slice(1)];
  }, []);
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
    // Never a theme that the chosen filter hides.
    setFilter(f => (filterThemes(gallery, f).some(t => t.id === l.themeId) ? f : 'All'));
    setWp(l.settings);
    setWpUri(l.wallpaperUri ?? '');
  };
  const shown = gallery.find(t => t.id === previewId) ?? gallery[0];
  const current = gallery.find(t => t.id === selectedTheme) ?? gallery[0];

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => { setUndo(null); settleRef.current(); }, 6000);
    return () => clearTimeout(t);
  }, [undo]);

  const lookOf = (themeId: number, uri: string | null = null, settings: WallpaperSettings = DEFAULT_WALLPAPER) => viewLook(colors, isDark, gallery, themeId, uri, settings);
  const strip = useMemo<StripItem[]>(
    () => filterThemes(gallery, filter).map(t => ({ id: String(t.id), name: t.name, label: `${t.name} theme`, look: viewLook(colors, isDark, gallery, t.id) })),
    [gallery, filter, colors, isDark],
  );
  const chooseFilter = (f: 'All' | ThemeGroup) => {
    const list = filterThemes(gallery, f);
    if (!list.some(t => t.id === previewId)) setPreviewId(list[0]!.id);
    setFilter(f);
  };
  // Leaving the wallpaper part without setting it: back to what the chat has.
  const closeWallpaper = () => { setMode('gallery'); showSaved(); };
  const [ask, setAsk] = useState<(LookChange & { run: () => void }) | null>(null);
  const [party, setParty] = useState<{ effect: ScreenEffect; key: number } | null>(null);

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
  const peer = conv?.name?.trim().split(/\s+/)[0] || 'the other person';
  const everyone = isGroup ? 'Everyone in the group will see it.' : `You and ${peer} will both see it.`;
  /** What the chat looks like now, with a wallpaper of its own if it has one. */
  const nowLook = () => ({ name: own?.settings.color ? 'Colour' : own?.wallpaperUri ? builtInOf(own.wallpaperUri)?.name ?? (own.wallpaperUri === PLAIN_URI ? 'Default' : 'Your photo') : current.name, look: lookOf(selectedTheme, own?.wallpaperUri, own?.settings) });
  const askTheme = () => setAsk({
    title: `Use the ${shown.name} Theme?`, confirm: 'Set Theme', who: everyone, announced: !asPage,
    from: nowLook(), to: { name: shown.name, look: lookOf(shown.id) },
    replaces: own?.wallpaperUri || own?.settings.color ? 'It replaces the wallpaper this chat has now.' : undefined,
    run: () => {
      applyTheme();
      const effect = shown.celebrate;
      if (effect) setTimeout(() => setParty(p => ({ effect, key: (p?.key ?? 0) + 1 })), 300);
    },
  });
  const askWallpaper = () => {
    const uri = wpUri.trim() || null;
    const mine = !wp.color && isPrivateWallpaper(uri);
    const name = wp.color ? 'Colour' : mine ? 'Your photo' : builtInOf(uri)?.name ?? 'Default';
    setAsk({
      title: mine ? 'Use This Photo?' : wp.color ? 'Use This Colour?' : `Use the ${name} Wallpaper?`, confirm: 'Set Wallpaper',
      who: mine ? 'Only you will see it. Your photo stays on this phone.' : everyone, privately: mine, announced: !mine && !asPage,
      from: nowLook(), to: { name, look: lookOf(selectedTheme, uri, wp) },
      run: () => void saveWallpaper(),
    });
  };
  const wpLook = lookOf(selectedTheme, wpUri.trim() || null, wp);
  const stageLook = mode === 'wallpaper' ? wpLook : lookOf(previewId);
  const wpSame = (wpUri.trim() || null) === (own?.wallpaperUri ?? null) && JSON.stringify(wp) === JSON.stringify(own?.settings);
  const slide = (by: 1 | -1) => {
    const next = nextDesign(wpUri, wp, by);
    if (!next) return;
    haptic('select');
    setWpUri(next.uri);
    setWp(next.settings);
  };
  const fling = Gesture.Race(
    Gesture.Fling().direction(Directions.LEFT).runOnJS(true).onStart(() => slide(1)),
    Gesture.Fling().direction(Directions.RIGHT).runOnJS(true).onStart(() => slide(-1)),
  );
  const shortcut = (Icon: LucideIcon, color: string, label: string, onPress: () => void) => (
    <Press scale={0.95} feel="light" onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ flex: 1, height: 74, borderRadius: 20, alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: colors.cardBg }}>
      <IconTile size={32} round={11} color={color}><Icon size={18} color="#FFFFFF" strokeWidth={2.2} /></IconTile>
      <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: colors.textPrimary }}>{label}</Text>
    </Press>
  );
  const note = !conversationId ? 'Themes are set for one chat at a time. Open a chat, tap its name, then Theme.' : locked ? 'Only group admins can change the theme and wallpaper.' : null;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: colors.background }}>
      <ScreenBars icons={stageLook.dark ? 'light' : 'dark'} />
      <View style={{ flex: 1 }}>
        {mode === 'wallpaper' ? (
          <GestureDetector gesture={fling}>
            <View style={{ flex: 1 }} accessible accessibilityLabel="Preview of the wallpaper">
              <FadingBackdrop look={wpLook} />
              <SampleChat look={wpLook} themeId={selectedTheme} />
            </View>
          </GestureDetector>
        ) : (
          <ThemePager key={filter} items={strip} value={String(previewId)} themeIdOf={Number} onChange={id => setPreviewId(Number(id))} />
        )}
        <StageTop title={mode === 'wallpaper' ? 'Wallpaper' : 'Chat Theme'} onBack={() => (mode === 'wallpaper' ? closeWallpaper() : navigation?.goBack?.())} />
      </View>
      {mode === 'wallpaper' ? (
        <StagePanel footer={<Button title={wpSame ? 'Current Wallpaper' : 'Use This Wallpaper'} disabled={wpSame || (!wpUri.trim() && !wp.color)} onPress={askWallpaper} />}>
          <WallpaperPanel
            uri={wpUri} settings={wp} themes={gallery} themeId={selectedTheme} savedUri={own?.settings.color ? '' : own?.wallpaperUri ?? ''}
            onChange={n => { setWpUri(n.uri); setWp(n.settings); }}
            onRemove={own?.wallpaperUri || own?.settings.color ? removeWallpaper : undefined}
            plainNow={selectedTheme === 1}
          />
        </StagePanel>
      ) : (
        <StagePanel
          footer={(
            <>
              {undo ? (
                <Animated.View entering={FadeInDown.duration(220)} accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', height: 50, paddingLeft: 4, gap: 8 }}>
                  <CheckCircle2 size={19} color={colors.success} strokeWidth={2.3} />
                  <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 14.5, fontWeight: '600' }}>{undo.label}</Text>
                  <Press scale={0.92} feel="light" onPress={doUndo} accessibilityRole="button" accessibilityLabel="Undo change" style={{ height: 36, paddingHorizontal: 16, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.cardBg }}>
                    <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: 14.5 }}>Undo</Text>
                  </Press>
                </Animated.View>
              ) : null}
              {/* Right after setting a theme, Undo takes the button's place, so nothing jumps. */}
              {undo && previewId === selectedTheme ? null : <Button title={!conversationId ? 'Open a chat to use a theme' : locked ? 'Only admins can change this' : previewId === selectedTheme ? 'Current Theme' : 'Use This Theme'} disabled={!canEdit || previewId === selectedTheme} onPress={askTheme} />}
            </>
          )}
        >
          <Animated.View key={shown.id} entering={FadeIn.duration(200)} style={{ paddingHorizontal: 18 }} accessibilityLiveRegion="polite">
            <Text style={{ color: colors.textPrimary, fontSize: 21, fontWeight: '800' }}>{shown.name}</Text>
            <Text numberOfLines={1} style={{ color: colors.textSecondary, fontSize: 14, marginTop: 1 }}>{shown.description}</Text>
          </Animated.View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 14, gap: 8 }}>
            {THEME_FILTERS.map(f => <Chip key={f} label={f} active={filter === f} onPress={() => chooseFilter(f)} />)}
          </ScrollView>
          <DesignStrip key={filter} items={strip} value={String(previewId)} current={String(selectedTheme)} onPick={id => setPreviewId(Number(id))} />
          <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 16 }}>
            {canEdit ? shortcut(ImageIcon, '#1FB37A', 'Wallpaper', () => { showSaved(); setMode('wallpaper'); }) : null}
            {shortcut(Sparkles, '#FF9F0A', 'Word Effects', () => navigation?.navigate?.('WordEffects'))}
            {shortcut(Smile, '#8E5CF7', 'Reactions', () => navigation?.navigate?.('Reactions', { conversationId }))}
          </View>
          {note ? <Text style={{ color: colors.textSecondary, fontSize: 13, paddingHorizontal: 20 }}>{note}</Text> : null}
        </StagePanel>
      )}
      <EffectPlayer effect={party?.effect ?? null} playKey={party?.key} />
      <LookConfirmSheet change={ask} onClose={() => setAsk(null)} onConfirm={() => { const run = ask?.run; setAsk(null); haptic('success'); run?.(); }} />
    </KeyboardAvoidingView>
  );
};

export default ThemeScreen;
