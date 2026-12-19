import React, { useEffect, useState } from 'react';
import { Clipboard, Pressable, Share, Text, View } from 'react-native';
import { Ban, Copy, Share2 } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Button, type } from '../../ui';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import { OFFER_LINK_MAX_USES, createOfferLink, revokeOfferLink, type OfferLink, type OfferLinkAudience, type ShopOffer } from '../../services/v2/shopChat';
import { ShopSheet } from './shared';

/**
 * shsshare: the same offer as a link for any app, through the phone's own share sheet.
 * Safer default: the link stops after 5 uses and ends with the offer. Turning it off is one button.
 */
export default function ShareOfferSheet({ visible, offer, shopName, customerName, onClose }: { visible: boolean; offer: ShopOffer | null; shopName: string; customerName: string; onClose: () => void }) {
  const c = useColors();
  const [audience, setAudience] = useState<OfferLinkAudience>('anyone');
  const [link, setLink] = useState<OfferLink | null>(null);
  useEffect(() => {
    if (visible) setAudience('anyone');
  }, [visible]);
  useEffect(() => {
    setLink(visible && offer ? createOfferLink(offer, audience) : null);
  }, [visible, offer, audience]);

  const until = offer ? new Date(offer.expiresAt).toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  const copy = () => { if (link) { Clipboard.setString(link.url); Toast.success('Link copied'); } };
  const share = async () => {
    if (!link) return;
    try { await Share.share({ message: `Special offer from ${shopName}: ${link.url}` }); } catch { Toast.error('Could not open sharing. Try Copy instead.'); }
  };
  const off = () => Dialog.alert('Turn off this link?', 'People who have it will no longer be able to add these items to a cart.', [
    { text: 'Keep link', style: 'cancel' },
    { text: 'Turn off', style: 'destructive', onPress: () => { if (link && revokeOfferLink(link.code)) { Toast.success('Link turned off'); onClose(); } else Toast.error('Could not turn off the link. Try again.'); } },
  ]);

  const seg = (value: OfferLinkAudience, label: string) => (
    <Pressable key={value} onPress={() => setAudience(value)} accessibilityRole="tab" accessibilityState={{ selected: audience === value }}
      style={{ flex: 1, minHeight: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: audience === value ? c.cardBg : 'transparent' }}>
      <Text style={{ color: c.textPrimary, fontSize: 14.5, fontWeight: audience === value ? '700' : '500' }}>{label}</Text>
    </Pressable>
  );

  return (
    <ShopSheet visible={visible} title="Share offer link" onClose={onClose}>
      {!link ? (
        <Text style={[type.sub, { color: c.textSecondary, paddingVertical: 12 }]}>Sharing an offer link is not available yet. The offer in this chat still works.</Text>
      ) : (
        <>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52, borderRadius: 14, backgroundColor: c.surface2, paddingLeft: 14, paddingRight: 4 }}>
            <Text selectable style={{ flex: 1, fontSize: 14.5, color: c.textPrimary }} numberOfLines={1}>{link.url.replace('https://', '')}</Text>
            <Pressable onPress={copy} accessibilityRole="button" accessibilityLabel="Copy link" style={{ minHeight: 44, minWidth: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              <Copy size={18} color={c.textPrimary} /><Text style={{ color: c.textPrimary, fontWeight: '600' }}>Copy</Text>
            </Pressable>
          </View>
          <Button title="Share link" icon={<Share2 size={18} color="#fff" />} onPress={share} style={{ marginTop: 12 }} />
          <Text style={[type.sectionLabel, { color: c.textSecondary, marginTop: 16, marginBottom: 6 }]}>Who can use it</Text>
          <View accessibilityRole="tablist" style={{ flexDirection: 'row', padding: 2, borderRadius: 12, backgroundColor: c.surface2 }}>
            {seg('anyone', 'Anyone with link')}{seg('customer', `Only ${customerName}`)}
          </View>
          <Text style={[type.caption, { color: c.textSecondary, marginTop: 10 }]}>
            {audience === 'anyone' ? 'Anyone with the link can add these items to a cart. They still choose whether to buy.' : `Only ${customerName} can use it.`} Stops after {OFFER_LINK_MAX_USES} uses or on {until}, whichever is first.
          </Text>
          <Button variant="danger" title="Turn off this link" icon={<Ban size={18} color="#fff" />} onPress={off} style={{ marginTop: 14 }} />
        </>
      )}
    </ShopSheet>
  );
}
