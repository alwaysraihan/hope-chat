import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Check, EyeOff, MoreHorizontal } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import type { Ad } from '../../services/v2/ads';
import { AdLogo, SponsoredTag } from './AdBits';

export type SponsoredState = 'ad' | 'hidden' | 'reported';

/**
 * The one sponsored row in the chat list. Press and hold, or the visible "..." button, opens the ad
 * options. After hide/report the row folds in place and says what changed (Undo for hide).
 */
export default function SponsoredRow({
  ad,
  state = 'ad',
  onPress,
  onMenu,
  onUndo,
}: {
  ad: Ad;
  state?: SponsoredState;
  onPress: () => void;
  onMenu: () => void;
  onUndo?: () => void;
}) {
  const c = useColors();
  if (state !== 'ad') {
    const hidden = state === 'hidden';
    return (
      <View accessibilityRole="alert" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 12, backgroundColor: c.surface }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: hidden ? c.surface2 : c.success }}>
          {hidden ? <EyeOff size={20} color={c.textPrimary} /> : <Check size={20} color="#fff" />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: c.textPrimary }}>{hidden ? 'Ad hidden' : 'Reported and hidden'}</Text>
          <Text style={{ fontSize: 13.5, color: c.textSecondary }}>
            {hidden ? `You won’t see ${ad.advertiser.name} ads again.` : 'The Hopenity team will review it.'}
          </Text>
        </View>
        {hidden && onUndo ? (
          <Pressable onPress={onUndo} accessibilityRole="button" accessibilityLabel={`Undo hiding ${ad.advertiser.name}`} style={{ minHeight: 44, minWidth: 64, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontWeight: '700', color: c.textPrimary }}>Undo</Text>
          </Pressable>
        ) : null}
      </View>
    );
  }
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onMenu}
      accessibilityRole="button"
      accessibilityLabel={`Sponsored. ${ad.advertiser.name}. ${ad.headline}. ${ad.cta}.`}
      accessibilityHint={`${ad.linkUrl ? 'Opens the advertiser’s link' : 'Opens the post in Hopenity'}. Press and hold for ad options.`}
      accessibilityActions={[{ name: 'more', label: 'Ad options' }]}
      onAccessibilityAction={() => onMenu()}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingRight: 4, minHeight: 72, backgroundColor: pressed ? c.surface2 : 'transparent' })}
    >
      <AdLogo ad={ad} />
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 16, fontWeight: '600', color: c.textPrimary }}>{ad.advertiser.name}</Text>
          <SponsoredTag />
        </View>
        <Text numberOfLines={1} style={{ fontSize: 14, color: c.textSecondary }}>{ad.headline}</Text>
      </View>
      <Pressable onPress={onMenu} accessibilityRole="button" accessibilityLabel="Ad options" hitSlop={4} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <MoreHorizontal size={22} color={c.textSecondary} />
      </Pressable>
    </Pressable>
  );
}
