/**
 * In-app replacement for React Native's `Alert.alert`.
 *
 *   Dialog.alert('Delete message?', 'It goes for both of you.', [
 *     { text: 'Delete', style: 'destructive', onPress: remove },
 *     { text: 'Cancel', style: 'cancel' },
 *   ]);
 *
 * Same arguments as `Alert.alert`, so call sites only change the name.
 * - A plain notice (no buttons, or one button with no action) becomes a toast:
 *   nothing to decide, so nothing to tap away.
 * - Anything with a choice becomes the 2.0 dialog: a centred card, title,
 *   short message, one full-width row per button. Cancel always sits last,
 *   destructive actions are red, the main action is pink and bold.
 *
 * Works outside React (services, class components) because the host
 * registers itself at mount; mount <DialogHost /> once in App.tsx.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { FullWindowOverlay } from 'react-native-screens';
import { AppColors, useAppTheme } from '../context/ThemeContext';
import { Toast } from './Toast';

export type DialogButton = {
  text?: string;
  onPress?: () => void;
  style?: 'default' | 'cancel' | 'destructive';
};

export type DialogOptions = {
  cancelable?: boolean;
  onDismiss?: () => void;
};

type Request = {
  id: number;
  title: string;
  message?: string;
  buttons: DialogButton[];
  options?: DialogOptions;
};

const CARD_IN = ZoomIn.springify().damping(18).stiffness(280).mass(0.7);

let nextId = 1;
let push: ((r: Request) => void) | null = null;
const early: Request[] = [];

const ERROR_RE = /error|fail|couldn|could not|can't|cannot|unable|invalid|not allowed|denied|wrong|problem|blocked/i;
const SUCCESS_RE = /saved|done|sent|copied|success|updated|added|removed|reported|submitted|created|thank|deleted|cancelled|canceled/i;

function toastFor(title: string, message?: string) {
  const text = message ? `${title}\n${message}` : title;
  const type = ERROR_RE.test(text) ? 'error' : SUCCESS_RE.test(title) ? 'success' : 'info';
  // Long notices stay up long enough to be read (about 4 words a second).
  const words = text.split(/\s+/).length;
  Toast.show(text, type, Math.min(8000, Math.max(2800, words * 260)));
}

export const Dialog = {
  alert(
    title: string,
    message?: string,
    buttons?: DialogButton[],
    options?: DialogOptions,
  ) {
    const list = buttons?.length ? buttons : [];
    const onlyOk = list.length <= 1 && !list[0]?.onPress && list[0]?.style !== 'destructive';
    if (onlyOk) {
      toastFor(title, message);
      options?.onDismiss?.();
      return;
    }
    const req: Request = { id: nextId++, title, message, buttons: list, options };
    if (push) push(req);
    else early.push(req);
  },
};

export function DialogHost() {
  const { colors, isDark } = useAppTheme();
  const styles = useMemo(() => makeStyles(colors), [colors]);
  const [queue, setQueue] = useState<Request[]>([]);

  useEffect(() => {
    push = r => setQueue(q => [...q, r]);
    if (early.length) setQueue(q => [...q, ...early.splice(0)]);
    return () => {
      push = null;
    };
  }, []);

  const current = queue[0];

  const close = useCallback((after?: () => void) => {
    setQueue(q => q.slice(1));
    // Run the action once the card is gone, like Alert does, so an action that
    // opens another dialog or navigates never fights this one.
    if (after) setTimeout(after, 0);
  }, []);

  if (!current) return null;

  const ordered = [
    ...current.buttons.filter(b => b.style !== 'cancel'),
    ...current.buttons.filter(b => b.style === 'cancel'),
  ];
  const cancelBtn = current.buttons.find(b => b.style === 'cancel');
  const canDismiss = !!cancelBtn || current.options?.cancelable === true;
  const dismiss = () => {
    if (!canDismiss) return;
    close(() => {
      cancelBtn?.onPress?.();
      current.options?.onDismiss?.();
    });
  };
  const accent = isDark ? colors.primary : colors.primaryStrong;

  const card = (
    <>
      <Pressable
        style={styles.scrim}
        onPress={dismiss}
        accessibilityLabel={canDismiss ? 'Close' : undefined}
        accessible={false}
      >
        <Animated.View entering={CARD_IN} style={styles.holder}>
        <Pressable
          // One item otherwise: a screen reader could not reach the buttons inside.
          accessible={false}
          style={styles.card}
          onPress={e => e.stopPropagation?.()}
          accessibilityViewIsModal
          accessibilityRole="alert"
        >
          <View style={styles.body}>
            <Text style={styles.title} accessibilityRole="header">
              {current.title}
            </Text>
            {current.message ? <Text style={styles.message}>{current.message}</Text> : null}
          </View>
          {ordered.map((b, i) => {
            const destructive = b.style === 'destructive';
            const cancel = b.style === 'cancel';
            const main = !destructive && !cancel && i === 0;
            return (
              <Pressable
                key={`${b.text}-${i}`}
                accessibilityRole="button"
                onPress={() => close(b.onPress)}
                style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
              >
                <Text
                  style={[
                    styles.btnText,
                    main && { color: accent, fontWeight: '700' },
                    destructive && { color: colors.error, fontWeight: '600' },
                  ]}
                >
                  {b.text ?? 'OK'}
                </Text>
              </Pressable>
            );
          })}
        </Pressable>
        </Animated.View>
      </Pressable>
    </>
  );

  // iOS refuses to open a second Modal while a sheet (also a Modal) is open: the box
  // never appeared and blocked every later one. A window overlay sits above both.
  if (Platform.OS === 'ios') {
    return (
      <FullWindowOverlay>
        <Animated.View key={current.id} entering={FadeIn.duration(150)} style={StyleSheet.absoluteFill}>
          {card}
        </Animated.View>
      </FullWindowOverlay>
    );
  }
  return (
    <Modal key={current.id} visible transparent animationType="fade" statusBarTranslucent onRequestClose={dismiss}>
      {card}
    </Modal>
  );
}

const makeStyles = (c: AppColors) =>
  StyleSheet.create({
    scrim: {
      flex: 1,
      backgroundColor: 'rgba(0,0,0,0.45)',
      alignItems: 'center',
      justifyContent: 'center',
      padding: 24,
    },
    holder: { width: '100%', maxWidth: 320 },
    card: {
      width: '100%',
      borderRadius: 26,
      backgroundColor: c.cardBg,
      overflow: 'hidden',
      shadowColor: '#000',
      shadowOpacity: 0.3,
      shadowRadius: 30,
      shadowOffset: { width: 0, height: 16 },
      elevation: 12,
    },
    body: { paddingHorizontal: 20, paddingTop: 22, paddingBottom: 16 },
    title: {
      fontSize: 17,
      lineHeight: 22,
      fontWeight: '700',
      textAlign: 'center',
      color: c.textPrimary,
    },
    message: {
      marginTop: 6,
      fontSize: 14,
      lineHeight: 20,
      textAlign: 'center',
      color: c.textSecondary,
    },
    btn: {
      minHeight: 50,
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: 16,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderTopColor: c.border,
    },
    btnPressed: { backgroundColor: c.surface2 },
    btnText: { fontSize: 16.5, color: c.textPrimary, textAlign: 'center' },
  });
