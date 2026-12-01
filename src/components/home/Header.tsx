import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { spacing, radius } from '../../theme';
import { Mail, PenSquare } from 'lucide-react-native';
import { useChirkutBadge } from '../../services/chirkutBadge';
import Hopenity from '../../assets/hopenity-logo.png';
import FastImage from '@d11/react-native-fast-image';
import { useAppTheme } from '../../context/ThemeContext';
import { useLanguage } from '../../context/LanguageContext';

type HeaderProps = {
  /** চিরকুট inbox (left of the camera). */
  onChirkut?: () => void;
  onNewGroup?: () => void;
};

const Header = ({ onChirkut, onNewGroup }: HeaderProps) => {
  const { colors: colorss, isDark } = useAppTheme();
  const { lang } = useLanguage();
  const chirkutLabel = lang === 'bn' ? 'চিঠি' : 'Chithi';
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
      chirkut: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        height: 36,
        paddingLeft: 11,
        paddingRight: 13,
        borderRadius: 18,
        borderWidth: 1,
      },
      chirkutText: { color: colorss.primary, fontFamily: 'Galada-Regular', fontSize: 17, lineHeight: 30, paddingTop: 3 },
      count: { backgroundColor: colorss.primary, minWidth: 18, right: -4 },
      tag: {
        position: 'absolute',
        top: -7,
        right: -6,
        paddingHorizontal: 5,
        height: 16,
        borderRadius: 8,
        borderWidth: 1.5,
        borderColor: colorss.background,
        backgroundColor: '#F59E0B',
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
        style={{ width: 112, height: 37 }}
      />
      <View style={styles.actions}>
        {onChirkut ? (
          <TouchableOpacity
            style={[styles.chirkut, { backgroundColor: isDark ? 'rgba(255,78,140,0.16)' : '#FFEFF5', borderColor: isDark ? 'rgba(255,78,140,0.35)' : '#FFD3E3' }]}
            onPress={onChirkut}
            activeOpacity={0.8}
            accessibilityRole="button"
            accessibilityLabel={
              chirkut.unread > 0 ? `${chirkutLabel}, ${chirkut.unread} new` : chirkut.isNew ? `${chirkutLabel}, new` : chirkutLabel
            }
          >
            <Mail color={colorss.primary} size={16} strokeWidth={2.2} />
            <Text style={styles.chirkutText}>{chirkutLabel}</Text>
            {chirkut.isNew ? (
              <View style={styles.tag}>
                <Text style={styles.tagText}>NEW</Text>
              </View>
            ) : chirkut.unread > 0 ? (
              <View style={[styles.tag, styles.count]}>
                <Text style={[styles.tagText, { fontSize: 10 }]}>
                  {chirkut.unread > 99 ? '99+' : chirkut.unread}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity
          style={[styles.iconBtn, { backgroundColor: colorss.surface }]}
          onPress={onNewGroup}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel="Create new group"
        >
          <PenSquare color={colorss.textPrimary} size={19} />
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default Header;
