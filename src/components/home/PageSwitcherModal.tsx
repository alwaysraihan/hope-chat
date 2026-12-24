import React, { useCallback, useEffect, useMemo, useState } from 'react';
import SheetModal from '../../ui/SheetModal';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import FastImage from '@d11/react-native-fast-image';
import { Check, UserPlus, X } from 'lucide-react-native';

import { useColors } from '../../context/ThemeContext';
import { IC_PROFILE } from '../../assets';
import { useAppDispatch, useAppSelector } from '../../hooks/redux';
import {
  selectAuthToken,
  selectHopenityProfile,
  selectActivePage,
  setActivePage,
} from '../../redux/features/auth/authSlice';
import { fetchMyPages, type OwnedPage } from '../../services/pageService';
import LogoutSheet from '../LogoutSheet';
import { useT } from '../../hooks/useT';
import { switchToOtherAccount } from '../../services/otherAccountSignIn';

type Props = {
  visible: boolean;
  onClose: () => void;
};

export default function PageSwitcherModal({ visible, onClose }: Props) {
  const colorss = useColors();
  const styles = useMemo(() => makeStyles(colorss), [colorss]);
  const dispatch = useAppDispatch();
  const token = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);
  const activePage = useAppSelector(selectActivePage);

  const [pages, setPages] = useState<OwnedPage[]>([]);
  const [loading, setLoading] = useState(false);
  const t = useT();
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (!visible || !token) return;
    setLoading(true);
    fetchMyPages(token).then(p => {
      setPages(p);
      setLoading(false);
    });
  }, [visible, token]);

  const select = useCallback(
    (page: OwnedPage | null) => {
      dispatch(setActivePage(page));
      onClose();
    },
    [dispatch, onClose],
  );

  const isPersonal = activePage === null;

  // The sheet closes first: two modals at once do not stack reliably on iOS.
  const askOtherAccount = () => {
    onClose();
    setTimeout(() => setLeaving(true), 250);
  };

  return (
    <>
    <SheetModal visible={visible} onClose={onClose}>
      <View style={styles.sheet}>
        <View style={styles.handle} />

        <View style={styles.header}>
          <Text style={styles.title}>Switch inbox</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <X size={20} color={colorss.textSecondary} />
          </TouchableOpacity>
        </View>

        <ScrollView bounces={false} style={styles.list} contentContainerStyle={{ paddingBottom: 8 }}>
        {/* Personal account row */}
        <TouchableOpacity
          style={[styles.row, isPersonal && styles.rowActive]}
          onPress={() => select(null)}
          activeOpacity={0.7}
        >
          <FastImage
            source={profile?.avatarUrl ? { uri: profile.avatarUrl } : IC_PROFILE}
            style={styles.avatar}
          />
          <View style={styles.info}>
            <Text style={styles.name}>{profile?.displayName ?? 'Personal account'}</Text>
            <Text style={styles.sub}>Personal</Text>
          </View>
          {isPersonal && <Check size={18} color={colorss.primary} />}
        </TouchableOpacity>

        {loading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator size="small" color={colorss.primary} />
          </View>
        )}

        {pages.map(page => {
          const active = activePage?.id === page.id;
          return (
            <TouchableOpacity
              key={page.id}
              style={[styles.row, active && styles.rowActive]}
              onPress={() => select(page)}
              activeOpacity={0.7}
            >
              <FastImage
                source={page.image ? { uri: page.image } : IC_PROFILE}
                style={styles.avatar}
              />
              <View style={styles.info}>
                <Text style={styles.name}>{page.name}</Text>
                <Text style={styles.sub}>Page</Text>
              </View>
              {active && <Check size={18} color={colorss.primary} />}
            </TouchableOpacity>
          );
        })}

        {!loading && pages.length === 0 && (
          <Text style={styles.empty}>You don't have any pages yet.</Text>
        )}
        </ScrollView>
        {/* Outside the list, so it is in reach however many pages there are. */}
        <TouchableOpacity
          style={[styles.row, styles.footer]}
          onPress={askOtherAccount}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={t.switch_account_cta}
        >
          <View style={[styles.avatar, styles.addIcon]}>
            <UserPlus size={22} color={colorss.primary} />
          </View>
          <Text style={[styles.name, styles.info]}>{t.switch_account_cta}</Text>
        </TouchableOpacity>
      </View>
    </SheetModal>
    <LogoutSheet
      visible={leaving}
      switching
      onClose={() => setLeaving(false)}
      onConfirm={removeFromDevice => {
        setLeaving(false);
        switchToOtherAccount(dispatch, removeFromDevice);
      }}
    />
    </>
  );
}

const makeStyles = (colorss: ReturnType<typeof useColors>) => StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheet: {
    backgroundColor: colorss.white,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingBottom: 32,
    maxHeight: '80%',
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: colorss.border,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 4,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colorss.border,
  },
  title: {
    fontSize: 16,
    fontWeight: '700',
    color: colorss.textPrimary,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 12,
    gap: 12,
  },
  rowActive: {
    backgroundColor: colorss.primaryTint,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colorss.backgroundDeep,
  },
  list: { flexShrink: 1 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colorss.border },
  addIcon: { alignItems: 'center', justifyContent: 'center', backgroundColor: colorss.primaryTint },
  info: { flex: 1 },
  name: {
    fontSize: 15,
    fontWeight: '600',
    color: colorss.textPrimary,
  },
  sub: {
    fontSize: 12,
    color: colorss.textSecondary,
    marginTop: 2,
  },
  loadingRow: {
    paddingVertical: 20,
    alignItems: 'center',
  },
  empty: {
    color: colorss.textSecondary,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
