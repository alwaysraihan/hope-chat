import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dimensions, Pressable, ScrollView, Text, View } from 'react-native';
import { Image as ImageIcon, Smile, Sparkles } from 'lucide-react-native';
import { NavHeader, Group, Row, Chip, Button } from '../ui';
import {
  THEME_FILTERS,
  filterThemes,
  getThemeGallery,
  getWallpaperSettings,
  setWallpaperSettings,
  type ThemeGroup,
  type WallpaperSettings,
} from '../services/v2/expression';
import { ThemePreviewCard, ThemeTile, ApplyThemeSheet } from '../components/expression/ThemeParts';
import WallpaperPanel from '../components/expression/WallpaperPanel';
import {
  getChatAppearance,
  setChatAppearance,
  getConvAppearance,
  setConvAppearance,
  getEffectiveAppearance,
} from '../services/chatPrefs';
import { useAppTheme } from '../context/ThemeContext';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { fetchChatTheme, saveChatTheme } from '../services/userSettingsService';
import { callSocket } from '../services/callSocket';
import { useChats } from '../context/ChatsContext';
import { Toast } from '../components/Toast';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

const SCREEN_WIDTH = Dimensions.get('window').width;
// The route is a fit-to-contents formSheet, which collapses flex:1 and hides the header and bottom bar. A fixed height keeps both visible.

const ThemeScreen = ({ navigation, route }: { navigation: any; route?: any }) => {
  const { isDark, toggleDarkMode, colors } = useAppTheme();
  const insets = useSafeAreaInsets();
  const conversationId: string | undefined = route?.params?.conversationId;
  const token = useAppSelector(selectAuthToken);
  const { conversations } = useChats();
  const conv = conversationId ? conversations.find(c => c.id === conversationId) : undefined;
  // Groups and v2-native DMs are ChatThreads — see sharedPrefScope.
  const isV2 = !!conv && (!!conv.isGroup || !conv.isV1Chat);
  // Set once the user taps a theme, so the on-open server read (which can land
  // a moment later) never reverts the choice they just made.
  const userPickedRef = useRef(false);

  const appearance = useMemo(
    () => (conversationId ? getEffectiveAppearance(conversationId) : getChatAppearance()),
    [conversationId],
  );
  const [selectedTheme, setSelectedTheme] = useState(appearance.themePresetId);
  const [wallpaperUri, setWallpaperUri] = useState(appearance.wallpaperUri ?? '');

  // A per-chat theme is shared with the other participant, so the server is the
  // source of truth: pull it on open and follow live changes from the peer.
  useEffect(() => {
    if (!conversationId || !token) return;
    let cancelled = false;
    fetchChatTheme(conversationId, token, isV2)
      .then(remote => {
        const id = Number(remote);
        if (cancelled || userPickedRef.current || !Number.isFinite(id) || id <= 0) return;
        setConvAppearance(conversationId, { themePresetId: id });
        setSelectedTheme(id);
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
      const id = Number(theme);
      if (!Number.isFinite(id) || id <= 0) return;
      setConvAppearance(conversationId, { themePresetId: id });
      setSelectedTheme(id);
    });
  }, [conversationId]);

  const saveAppearance = (patch: { themePresetId?: number; wallpaperUri?: string | null; reactionEmojiPalette?: string[] }) => {
    if (conversationId) {
      setConvAppearance(conversationId, patch);
    } else {
      setChatAppearance(patch);
    }
  };

  const handleSelectTheme = (id: number) => {
    userPickedRef.current = true;
    setSelectedTheme(id);
    saveAppearance({ themePresetId: id });
    // Push to the peer. Wallpaper URLs stay local (they are device paths); only
    // the preset is shared.
    if (conversationId && token) {
      void saveChatTheme(conversationId, String(id), token, isV2).then(ok => {
        if (!ok) Toast.error('Theme applied here, but could not sync to the chat.');
      });
    }
    // Dark mode toggle only applies to global setting (affects UI chrome, not per-chat)
    if (!conversationId) {
      if (id === 2 && !isDark) toggleDarkMode();
      else if (id !== 2 && isDark) toggleDarkMode();
    }
  };

  const gallery = useMemo(() => {
    // The default theme follows light and dark, so its preview must too.
    const all = getThemeGallery().map(t => (t.id === 1 ? { ...t, bg: [colors.cardBg], incoming: colors.bubbleIn, incomingText: colors.bubbleTextIn, outgoing: colors.bubbleOut, outgoingText: colors.bubbleTextOut } : t));
    return [...all.filter(t => t.id === 1), ...all.filter(t => t.id !== 1)];
  }, [colors]);
  const [previewId, setPreviewId] = useState(selectedTheme);
  const [filter, setFilter] = useState<'All' | ThemeGroup>('All');
  const [applyOpen, setApplyOpen] = useState(false);
  const [undo, setUndo] = useState<{ prev: number; name: string } | null>(null);
  const [mode, setMode] = useState<'gallery' | 'wallpaper'>('gallery');
  const [wp, setWp] = useState<WallpaperSettings>(() => getWallpaperSettings(conversationId));
  const [wpUri, setWpUri] = useState(wallpaperUri);
  const shown = gallery.find(t => t.id === previewId) ?? gallery[0];
  const current = gallery.find(t => t.id === selectedTheme) ?? gallery[0];
  const tileW = (SCREEN_WIDTH - 28 - 20) / 3;
  const isGroup = !!conv?.isGroup;

  useEffect(() => {
    if (!undo) return;
    const t = setTimeout(() => setUndo(null), 6000);
    return () => clearTimeout(t);
  }, [undo]);

  const apply = (scope: 'chat' | 'all') => {
    const prev = selectedTheme;
    setApplyOpen(false);
    if (scope === 'all') setChatAppearance({ themePresetId: previewId });
    handleSelectTheme(previewId);
    setUndo({ prev, name: shown.name });
  };
  const doUndo = () => {
    if (!undo) return;
    handleSelectTheme(undo.prev);
    setPreviewId(undo.prev);
    setUndo(null);
  };
  const saveWallpaper = () => {
    setWallpaperSettings(conversationId, wp);
    saveAppearance({ wallpaperUri: wpUri.trim() || null });
    Toast.success('Wallpaper set for this chat');
    setMode('gallery');
  };
  const removeWallpaper = () => {
    setWp(setWallpaperSettings(conversationId, { color: null, blur: 0, dim: 10, darkDim: 30 }));
    setWpUri('');
    saveAppearance({ wallpaperUri: null });
    Toast.success('Wallpaper removed');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <NavHeader title={mode === 'wallpaper' ? 'Wallpaper' : 'Chat theme'} onBack={() => (mode === 'wallpaper' ? setMode('gallery') : navigation?.goBack?.())} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={{ marginTop: 6, marginBottom: 10 }}>
          <ThemePreviewCard theme={mode === 'wallpaper' ? current : shown} wallpaperUri={wpUri.trim() || null} wallpaperColor={wp.color} dim={wp.dim} blur={wp.blur} />
          {mode === 'gallery' ? (
            <View style={{ paddingHorizontal: 20, paddingTop: 10 }}>
              <Text style={{ color: colors.textPrimary, fontSize: 16, fontWeight: '700' }}>{shown.name}</Text>
              <Text style={{ color: colors.textSecondary, fontSize: 13.5 }}>{shown.description}</Text>
            </View>
          ) : null}
        </View>
        {mode === 'wallpaper' ? (
          <WallpaperPanel uri={wpUri} settings={wp} onChange={n => { setWpUri(n.uri); setWp(n.settings); }} onSave={saveWallpaper} onRemove={removeWallpaper} />
        ) : (
          <>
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
                <Row first icon={<ImageIcon size={18} color="#FFFFFF" />} iconBg="#1A8F66" title="Wallpaper" subtitle="Photo or colour" onPress={() => setMode('wallpaper')} />
                <Row icon={<Sparkles size={18} color="#0E0F14" />} iconBg="#FF9F0A" title="Word effects" subtitle="Birthday, Eid and more" onPress={() => navigation?.navigate?.('WordEffects')} />
                <Row icon={<Smile size={18} color="#0E0F14" />} iconBg="#FFC83D" title="Quick reactions" subtitle="Choose your six" onPress={() => navigation?.navigate?.('Reactions', { conversationId })} />
              </Group>
              <Text style={{ color: colors.textSecondary, fontSize: 13, paddingHorizontal: 20, paddingTop: 10 }}>Both of you see the theme. The chat says who changed it.</Text>
            </View>
          </>
        )}
      </ScrollView>
      {mode === 'gallery' ? (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: 16, paddingBottom: Math.max(insets.bottom, 12) + 16, backgroundColor: colors.cardBg, borderTopWidth: 0.5, borderTopColor: colors.hairline }}>
          {undo ? (
            <View accessibilityRole="alert" style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, marginBottom: 8, gap: 8 }}>
              <Text style={{ flex: 1, color: colors.textPrimary, fontSize: 14.5, fontWeight: '600' }}>{'Theme set for this chat'}</Text>
              <Pressable onPress={doUndo} accessibilityRole="button" accessibilityLabel="Undo theme change" style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', alignItems: 'center' }}>
                <Text style={{ color: colors.primaryStrong, fontWeight: '700', fontSize: 15 }}>Undo</Text>
              </Pressable>
            </View>
          ) : null}
          <Button title={previewId === selectedTheme ? 'Current theme' : 'Use this theme'} disabled={previewId === selectedTheme} onPress={() => setApplyOpen(true)} />
        </View>
      ) : null}
      <ApplyThemeSheet visible={applyOpen} theme={shown} canScope={!!conversationId} isGroup={isGroup} onClose={() => setApplyOpen(false)} onApply={apply} />
    </View>
  );
};

export default ThemeScreen;
