import React from 'react';
import { Image, Modal, Pressable, Text, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';
import type { Ad } from '../../services/v2/ads';

/** Rounded-square shop logo: a square (not a circle) so an ad is never mistaken for a person. */
export function AdLogo({ ad, size = 52 }: { ad: Pick<Ad, 'advertiser'>; size?: number }) {
  const c = useColors();
  const { name, logo } = ad.advertiser;
  return logo ? (
    <Image source={{ uri: logo }} accessibilityIgnoresInvertColors style={{ width: size, height: size, borderRadius: size * 0.27 }} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: size * 0.27, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontSize: size * 0.42, fontWeight: '800', color: c.textPrimary }}>{name.slice(0, 1).toUpperCase()}</Text>
    </View>
  );
}

/** The label is always text ("Sponsored"), never colour alone. */
export function SponsoredTag() {
  const c = useColors();
  return (
    <View style={{ borderRadius: 6, borderWidth: 1, borderColor: c.textSecondary, paddingHorizontal: 6, paddingVertical: 1 }}>
      <Text style={{ fontSize: 11.5, fontWeight: '700', color: c.textSecondary }}>Sponsored</Text>
    </View>
  );
}

/** Bottom sheet shell shared by the ad sheets. */
export function AdSheet({ visible, title, onClose, children }: { visible: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  const c = useColors();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} accessibilityViewIsModal>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" />
      <View style={{ backgroundColor: c.background, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingTop: 10, paddingBottom: 28, maxHeight: '85%' }}>
        <View style={{ width: 40, height: 4, borderRadius: 2, backgroundColor: c.hairline, alignSelf: 'center', marginBottom: 12 }} />
        <Text accessibilityRole="header" style={{ textAlign: 'center', fontSize: 17, fontWeight: '700', color: c.textPrimary, marginBottom: 10 }}>
          {title}
        </Text>
        {children}
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ minHeight: 48, alignItems: 'center', justifyContent: 'center', marginTop: 8 }}>
          <Text style={{ color: c.textSecondary, fontWeight: '600', fontSize: 16 }}>Close</Text>
        </Pressable>
      </View>
    </Modal>
  );
}
