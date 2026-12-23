import React, { useCallback, useEffect, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BellOff, Bell, Info, Lock, Megaphone } from 'lucide-react-native';
import { useColors } from '../context/ThemeContext';
import { IconButton, NavHeader, type } from '../ui';
import { OfficialAvatar, OfficialBadge } from '../components/official/OfficialAvatar';
import { clearChatNotification } from '../services/notifications/messageNotification';
import { V2_MOCKS_ENABLED } from '../services/v2/mockFlag';
import MediaPreviewModal from '../components/message/ImagePreviewModal';
import { officialTarget } from '../services/v2/officialLinks';
import { Toast } from '../components/Toast';
import UpdateCard from '../components/official/UpdateCard';
import {
  getOfficialAccount,
  getOfficialMuted,
  getOfficialUpdates,
  markOfficialRead,
  myOfficialReactions,
  onOfficialChanged,
  refreshOfficial,
  setOfficialMuted,
  toggleOfficialReaction,
} from '../services/v2/officialAccount';

/** Official HopeChat account: verified, read-only thread of update cards. */
export default function OfficialChatScreen() {
  const c = useColors();
  const nav = useNavigation<any>();
  const insets = useSafeAreaInsets();
  const [, force] = useState(0);
  const account = getOfficialAccount();
  const updates = getOfficialUpdates();
  const [muted, setMuted] = useState(getOfficialMuted());
  useEffect(() => {
    // The home list listens for updates and refreshes the cache; an update shown here is read.
    const off = onOfficialChanged(() => { setMuted(getOfficialMuted()); force(n => n + 1); markOfficialRead(); });
    markOfficialRead();
    void refreshOfficial();
    void clearChatNotification('hopechat-official');
    return off;
  }, []);

  const react = useCallback((id: string, emoji: string) => {
    toggleOfficialReaction(id, emoji);
    force(n => n + 1);
  }, []);

  const [media, setMedia] = useState<{ url: string; type: 'image' | 'video' } | null>(null);
  const open = (link: string) => {
    const to = officialTarget(link);
    const failed = () => Toast.error("Couldn't open this link.");
    if (!to) return void Toast.info('Update HopeChat to open this.');
    if (to.kind === 'screen') return void nav.navigate(to.name, to.params);
    if (to.kind === 'web') return void Linking.openURL(to.web).catch(failed);
    Linking.canOpenURL(to.app)
      .then(ok => Linking.openURL(ok ? to.app : to.web))
      .catch(() => Linking.openURL(to.web).catch(failed));
  };

  let lastDay = '';
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader
        onBack={() => nav.goBack()}
        left={
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <OfficialAvatar size={38} />
            <View>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text style={[type.headline, { color: c.textPrimary }]}>{account.name}</Text>
                <OfficialBadge />
              </View>
              <Text style={[type.caption, { color: c.textSecondary }]}>Official · updates only</Text>
            </View>
          </View>
        }
        right={<IconButton label="About this account" onPress={() => nav.navigate('OfficialInfo')} icon={<Info size={22} color={c.textPrimary} />} />}
      />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 24, gap: 10 }}>
        <View style={{ alignItems: 'center', paddingVertical: 8, gap: 4 }}>
          <OfficialAvatar size={72} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 6 }}>
            <Text style={{ fontSize: 19, fontWeight: '800', color: c.textPrimary }}>{account.name}</Text>
            <OfficialBadge size={18} />
          </View>
          <Text style={{ fontSize: 13, color: c.textSecondary }}>{account.tagline}</Text>
        </View>
        {/* Ads are not live yet: no row that opens an empty page. */}
        {V2_MOCKS_ENABLED ? (
        <Pressable onPress={() => nav.navigate('BusinessOffers')} accessibilityRole="button" accessibilityLabel="Business offers, sponsored and read-only" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 14, borderRadius: 16, backgroundColor: c.surface }}>
          <Megaphone size={20} color={c.textPrimary} />
          <View style={{ flex: 1 }}>
            <Text style={[type.rowTitle, { color: c.textPrimary }]}>Business offers</Text>
            <Text style={[type.caption, { color: c.textSecondary }]}>Sponsored · read-only</Text>
          </View>
        </Pressable>
        ) : null}
        {updates.map(u => {
          const showDay = u.day !== lastDay;
          lastDay = u.day;
          return (
            <View key={u.id} style={{ gap: 10 }}>
              {showDay ? <Text style={{ textAlign: 'center', fontSize: 12.5, color: c.textSecondary, marginTop: 6 }}>{u.day}</Text> : null}
              <UpdateCard
                update={u}
                mine={myOfficialReactions(u.id)}
                onReact={e => react(u.id, e)}
                onAction={() => open(u.action?.link ?? '')}
                onMedia={() => setMedia(u.video ? { url: u.video, type: 'video' } : { url: u.image ?? '', type: 'image' })}
              />
            </View>
          );
        })}
      </ScrollView>
      <MediaPreviewModal visible={!!media} mediaUrl={media?.url ?? null} mediaType={media?.type} onClose={() => setMedia(null)} />
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: Math.max(insets.bottom, 12),
          backgroundColor: c.glass,
          borderTopWidth: 0.5,
          borderTopColor: c.glassBorder,
        }}
      >
        <Lock size={18} color={c.textSecondary} />
        <Text style={{ flex: 1, fontSize: 13.5, lineHeight: 18, color: c.textSecondary }}>Only HopeChat can send messages here. You can react.</Text>
        <Pressable
          onPress={() => setMuted(setOfficialMuted(!muted))}
          accessibilityRole="button"
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: c.surface }}
        >
          {muted ? <Bell size={16} color={c.textPrimary} /> : <BellOff size={16} color={c.textPrimary} />}
          <Text style={{ fontWeight: '600', fontSize: 14, color: c.textPrimary }}>{muted ? 'Unmute' : 'Mute'}</Text>
        </Pressable>
      </View>
    </View>
  );
}
