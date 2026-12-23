import React, { useMemo } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { useAfterClose } from '../../../ui/useAfterClose';
import { skipWhileClosed } from '../../../ui/skipWhileClosed';
import { BarChart3, ShoppingCart, Package, Camera, Image as ImageIcon, Mic, ShoppingBag, MapPin, FileText } from 'lucide-react-native';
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
}) => {
  const colors = useColors();
  const t = useT();
  const { bottom } = useSafeAreaInsets();
  const s = useMemo(
    () =>
      StyleSheet.create({
        backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' },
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
        cell: { width: '25%', alignItems: 'center', gap: 8 },
        tile: {
          width: 56,
          height: 56,
          borderRadius: 18,
          alignItems: 'center',
          justifyContent: 'center',
        },
        label: { fontSize: 12.5, color: colors.textPrimary, fontWeight: '500' },
      }),
    [colors, bottom],
  );

  const { afterClose, onDismiss } = useAfterClose();

  const items = [
    // Only actions that work today. Post, Chithi and Ask for help are in the
    // prototype but not built yet, so they are absent rather than dead.
    { key: 'photos', label: 'Photos', Icon: ImageIcon, run: onPhotos, tint: colors.success, ink: colors.success },
    { key: 'camera', label: 'Camera', Icon: Camera, run: onCamera, tint: '#0A84FF', ink: '#0A84FF' },
    { key: 'voice', label: 'Voice', Icon: Mic, run: onVoice, tint: colors.warning, ink: colors.warning },
    ...(onDocument ? [{ key: 'document', label: t.doc_document, Icon: FileText, run: onDocument, tint: '#5856D6', ink: '#5856D6' }] : []),
    { key: 'product', label: 'Product', Icon: ShoppingBag, run: onProduct, tint: colors.primary, ink: colors.primaryStrong },
    ...(onProducts ? [{ key: 'products', label: 'Products', Icon: Package, run: onProducts, tint: '#1FB37A', ink: '#1FB37A' }] : []),
    ...(onCart ? [{ key: 'cart', label: 'Cart', Icon: ShoppingCart, run: onCart, tint: '#FF9F0A', ink: '#FF9F0A' }] : []),
    ...(onLocation ? [{ key: 'location', label: 'Location', Icon: MapPin, run: onLocation, tint: '#0A84FF', ink: '#0A84FF' }] : []),
    ...(onPoll ? [{ key: 'poll', label: 'Poll', Icon: BarChart3, run: onPoll, tint: '#7C5CFF', ink: '#7C5CFF' }] : []),
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} onDismiss={onDismiss}>
      <Pressable style={s.backdrop} onPress={onClose} accessible={false}>
        <Pressable style={s.sheet} onPress={() => {}} accessible={false} onAccessibilityEscape={onClose}>
          <View style={s.grabber} />
          <View style={s.grid}>
            {items.map(({ key, label, Icon, run, tint, ink }) => (
              <Pressable
                key={key}
                style={s.cell}
                accessibilityRole="button"
                accessibilityLabel={label}
                onPress={() => {
                  afterClose(run);
                  onClose();
                }}
              >
                <View style={[s.tile, { backgroundColor: tint + '24' }]}>
                  <Icon size={26} color={ink} />
                </View>
                <Text style={s.label}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
};

export default React.memo(AttachSheet, skipWhileClosed);
