import React, { useMemo } from 'react';
import SheetModal, { SheetHandle } from '../../../ui/SheetModal';
import { StyleSheet, Text, View } from 'react-native';
import { IconTile } from '../../../ui/IconTile';
import { Pop, Press } from '../../../ui/motion';
import { useAfterClose } from '../../../ui/useAfterClose';
import { skipWhileClosed } from '../../../ui/skipWhileClosed';
import { BarChart3, ShoppingCart, Package, Camera, Image as ImageIcon, Mic, ShoppingBag, MapPin, FileText, Zap } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColors } from '../../../context/ThemeContext';
import { useT } from '../../../hooks/useT';

export interface AttachSheetProps {
  visible: boolean;
  onClose: () => void;
  onPhotos: () => void;
  onCamera: () => void;
  onVoice: () => void;
  onDocument?: () => void;
  /** Hoppi product share (opens the existing ShopSheet). */
  onProduct: () => void;
  /** Groups only: omit to hide the Poll tile. */
  onPoll?: () => void;
  /** Shop chats only: omit to hide. */
  onProducts?: () => void;
  onCart?: () => void;
  /** Share your location (asks permission first; never sends on its own). */
  onLocation?: () => void;
  /** Your saved replies. Omit while something is already typed. */
  onQuickReplies?: () => void;
}

/** Prototype `attach`: pink plus opens a grid of attachment sources. */
const AttachSheet: React.FC<AttachSheetProps> = ({
  visible,
  onClose,
  onPhotos,
  onCamera,
  onVoice,
  onDocument,
  onProduct,
  onPoll,
  onProducts,
  onCart,
  onLocation,
  onQuickReplies,
}) => {
  const colors = useColors();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  const s = useMemo(
    () =>
      StyleSheet.create({
        sheet: {
          backgroundColor: colors.cardBg,
          borderTopLeftRadius: 24,
          borderTopRightRadius: 24,
          paddingTop: 10,
          paddingHorizontal: 20,
          paddingBottom: Math.max(bottom, 16) + 8,
        },
        grabber: {
          alignSelf: 'center',
          width: 36,
          height: 5,
          borderRadius: 3,
          backgroundColor: colors.surface2,
          marginBottom: 18,
        },
        grid: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 },
        cell: { width: '25%' },
        item: { alignItems: 'center', gap: 8 },
        label: { fontSize: 12.5, color: colors.textPrimary, fontWeight: '500' },
      }),
    [colors, bottom],
  );

  const { afterClose, onDismiss } = useAfterClose();

  const items = [
    // Only actions that work today. Post, Chithi and Ask for help are in the
    // prototype but not built yet, so they are absent rather than dead.
    { key: 'photos', label: 'Photos', Icon: ImageIcon, run: onPhotos, tint: colors.success },
    { key: 'camera', label: 'Camera', Icon: Camera, run: onCamera, tint: '#0A84FF' },
    { key: 'voice', label: 'Voice', Icon: Mic, run: onVoice, tint: colors.warning },
    ...(onDocument ? [{ key: 'document', label: t.doc_document, Icon: FileText, run: onDocument, tint: '#5856D6' }] : []),
    { key: 'product', label: 'Product', Icon: ShoppingBag, run: onProduct, tint: colors.primary },
    ...(onProducts ? [{ key: 'products', label: 'Products', Icon: Package, run: onProducts, tint: '#1FB37A' }] : []),
    ...(onCart ? [{ key: 'cart', label: 'Cart', Icon: ShoppingCart, run: onCart, tint: '#FF9F0A' }] : []),
    ...(onLocation ? [{ key: 'location', label: 'Location', Icon: MapPin, run: onLocation, tint: colors.primary }] : []),
    ...(onPoll ? [{ key: 'poll', label: 'Poll', Icon: BarChart3, run: onPoll, tint: '#7C5CFF' }] : []),
    ...(onQuickReplies ? [{ key: 'quick', label: t.qr.title, Icon: Zap, run: onQuickReplies, tint: '#30B0C7' }] : []),
  ];

  return (
    <SheetModal visible={visible} onClose={onClose} onDismiss={onDismiss}>
      <View style={s.sheet}>
          <SheetHandle style={s.grabber} />
          <View style={s.grid}>
            {items.map(({ key, label, Icon, run, tint }, i) => (
              <Pop key={key} i={i} style={s.cell}>
              <Press
                scale={0.88}
                feel="light"
                style={s.item}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  afterClose(run);
                  onClose();
                }}
              >
                <IconTile color={tint} size={58} round={20} glow>
                  <Icon size={26} color="#FFFFFF" strokeWidth={2.1} />
                </IconTile>
                <Text style={s.label}>{label}</Text>
              </Press>
              </Pop>
            ))}
          </View>
      </View>
    </SheetModal>
  );
};

export default React.memo(AttachSheet, skipWhileClosed);
