import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius } from '../../theme';
import { Camera, PenSquare, StickyNote } from 'lucide-react-native';
import { useChirkutBadge } from '../../services/chirkutBadge';
import Hopenity from '../../assets/hopenity-logo.png';
import FastImage from '@d11/react-native-fast-image';
import { useAppTheme } from '../../context/ThemeContext';

type HeaderProps = {
  /** চিরকুট inbox (left of the camera). */
  onChirkut?: () => void;
  onCamera?: () => void;
  onNewGroup?: () => void;
};

const Header = ({ onChirkut, onCamera, onNewGroup }: HeaderProps) => {
  const { colors: colorss } = useAppTheme();
  const chirkut = useChirkutBadge();
  const styles = useMemo(() => {
    return StyleSheet.create({
      container: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: spacing.xl,
        paddingVertical: spacing.md,
      },
      actions: {
        flexDirection: 'row',
        gap: 10,
        alignItems: 'center',
      },
      iconBtn: {
        width: 40,
        height: 40,
        borderRadius: radius.full,
        backgroundColor: colorss.background,
        alignItems: 'center',
        justifyContent: 'center',
      },
      tag: {
        position: 'absolute',
        top: -2,
        right: -8,
        paddingHorizontal: 5,
        height: 16,
        borderRadius: 8,
        borderWidth: 1.5,
        borderColor: colorss.background,
        backgroundColor: colorss.primary,
        alignItems: 'center',
        justifyContent: 'center',
      },
      tagText: { color: '#FFFFFF', fontSize: 8.5, fontWeight: '800', letterSpacing: 0.4 },
    });
  }, [colorss.background, colorss.primary]);
  return (
    <View style={styles.container}>
      <FastImage
        source={Hopenity}
        resizeMode="contain"
        style={{ width: 138, height: 46 }}
      />
      <View style={styles.actions}>
        {onChirkut ? (
          <TouchableOpacity
            style={styles.iconBtn}
            onPress={onChirkut}
            activeOpacity={0.7}
            accessibilityLabel={
              chirkut.unread > 0 ? `চিরকুট, ${chirkut.unread} new` : chirkut.isNew ? 'চিরকুট, new' : 'চিরকুট'
            }
          >
            <StickyNote color={colorss.textPrimary} size={20} />
            {chirkut.isNew ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>NEW</Text>
              </View>
            ) : chirkut.unread > 0 ? (
              <View style={[styles.tag, { right: -4, minWidth: 18 }]}>
                <Text style={[styles.tagText, { fontSize: 10 }]}>{chirkut.unread > 99 ? '99+' : chirkut.unread}</Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ) : null}
        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onCamera}
          activeOpacity={0.7}
          accessibilityLabel="Open camera or story"
        >
          <Camera color={colorss.textPrimary} size={20} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.iconBtn}
          onPress={onNewGroup}
          activeOpacity={0.7}
          accessibilityLabel="Create new group"
        >
          <PenSquare color={colorss.textPrimary} size={20} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default Header;
