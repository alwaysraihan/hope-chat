import React, { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import { LogOut, Trash2 } from 'lucide-react-native';
import { AppColors, useAppTheme } from '../context/ThemeContext';
import { useT } from '../hooks/useT';
import { useAppSelector } from '../hooks/redux';
import { selectHopenityProfile } from '../redux/features/auth/authSlice';
import { Avatar } from '../ui';
import { unsavedAfterLastTry } from '../services/e2ee/archive';

type Props = {
  visible: boolean;
  onClose: () => void;
  /** removeFromDevice=true => also forget this account on this device. */
  onConfirm: (removeFromDevice: boolean) => void;
  /** Logging out in order to use another account: say so. */
  switching?: boolean;
};

/**
 * Messenger-style logout sheet: two clear choices, and a second confirm step
 * before anything is removed from the device.
 */
const LogoutSheet: React.FC<Props> = ({ visible, onClose, onConfirm, switching }) => {
  const { colors } = useAppTheme();
  const styles = useMemo(() => stylesFunc(colors), [colors]);
  const t = useT();
  const profile = useAppSelector(selectHopenityProfile);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [unsaved, setUnsaved] = useState(0);
  const [busy, setBusy] = useState(false);

  // Save the last messages while the person decides, and say so when some would be lost.
  useEffect(() => {
    if (!visible) return;
    let open = true;
    setUnsaved(0);
    void unsavedAfterLastTry().then(n => open && setUnsaved(n));
    return () => { open = false; };
  }, [visible]);

  const close = () => {
    setConfirmRemove(false);
    onClose();
  };
  const done = async (remove: boolean) => {
    if (busy) return;
    setBusy(true);
    await unsavedAfterLastTry();
    setBusy(false);
    setConfirmRemove(false);
    onConfirm(remove);
  };
  const name = profile?.displayName ?? '';

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={close} accessible={false}>
        <Pressable accessible={false} onAccessibilityEscape={close} style={styles.sheet} onPress={e => e.stopPropagation?.()}>
          <View style={styles.handle} />
          {confirmRemove ? (
            <>
              <View style={[styles.iconCircle, { backgroundColor: colors.error + '1A' }]}>
                <Trash2 size={26} color={colors.error} />
              </View>
              <Text style={styles.title}>{t.logout_remove_confirm_title}</Text>
              <Text style={styles.body}>{t.logout_remove_confirm_body}</Text>
              {unsaved > 0 && <Text style={[styles.body, { color: colors.error }]}>{t.logout_unsaved}</Text>}
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.btn, { backgroundColor: colors.error }, pressed && styles.pressed]}
                disabled={busy} onPress={() => void done(true)}
              >
                <Text style={styles.btnTextOn}>{t.logout_remove_confirm_cta}</Text>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
                onPress={() => setConfirmRemove(false)}
              >
                <Text style={styles.btnTextGhost}>{t.cancel}</Text>
              </Pressable>
            </>
          ) : (
            <>
              <Avatar uri={profile?.avatarUrl ?? null} name={name} size={56} />
              <Text style={styles.title}>
                {(switching ? t.switch_account_title : t.logout_sheet_title).replace('{name}', () => name)}
              </Text>
              {switching && <Text style={styles.body}>{t.switch_account_note}</Text>}
              {unsaved > 0 && <Text style={[styles.body, { color: colors.error }]}>{t.logout_unsaved}</Text>}

              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                disabled={busy} onPress={() => void done(false)}
              >
                <View style={[styles.optIcon, { backgroundColor: colors.primary + '1F' }]}>
                  <LogOut size={20} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.optTitle}>{t.logout_keep_title}</Text>
                  <Text style={styles.optBody}>{t.logout_keep_body}</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.option, pressed && styles.pressed]}
                onPress={() => setConfirmRemove(true)}
              >
                <View style={[styles.optIcon, { backgroundColor: colors.error + '1A' }]}>
                  <Trash2 size={20} color={colors.error} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.optTitle, { color: colors.error }]}>
                    {t.logout_remove_title}
                  </Text>
                  <Text style={styles.optBody}>{t.logout_remove_body}</Text>
                </View>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                style={({ pressed }) => [styles.btn, styles.btnGhost, pressed && styles.pressed]}
                onPress={close}
              >
                <Text style={styles.btnTextGhost}>{t.cancel}</Text>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
};

const stylesFunc = (c: AppColors) =>
  StyleSheet.create({
    backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    sheet: {
      backgroundColor: c.cardBg,
      borderTopLeftRadius: 24,
      borderTopRightRadius: 24,
      paddingHorizontal: 20,
      paddingTop: 10,
      paddingBottom: 32,
      alignItems: 'center',
    },
    handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: c.border, marginBottom: 16 },
    iconCircle: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center' },
    title: { fontSize: 18, fontWeight: '800', color: c.textPrimary, textAlign: 'center', marginTop: 12, marginBottom: 10 },
    body: { fontSize: 14, lineHeight: 20, color: c.textSecondary, textAlign: 'center', marginBottom: 22 },
    option: {
      alignSelf: 'stretch',
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      backgroundColor: c.surface,
      borderRadius: 18,
      padding: 14,
      marginBottom: 10,
    },
    optIcon: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
    optTitle: { fontSize: 15.5, fontWeight: '700', color: c.textPrimary, marginBottom: 2 },
    optBody: { fontSize: 13, lineHeight: 18, color: c.textSecondary },
    btn: { alignSelf: 'stretch', borderRadius: 14, paddingVertical: 15, alignItems: 'center', marginBottom: 10 },
    btnGhost: { backgroundColor: c.surface, marginTop: 4, marginBottom: 0 },
    btnTextOn: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
    btnTextGhost: { color: c.textPrimary, fontSize: 16, fontWeight: '600' },
    pressed: { opacity: 0.8 },
  });

export default LogoutSheet;
