import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useColors } from '../hooks/useColors';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  useWindowDimensions,
  Image,
  Pressable,
} from 'react-native';
import { X } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';

import { AppColors } from '../context/ThemeContext';
import { useLanguage } from '../context/LanguageContext';
import { Avatar, Button } from '../ui';
import { useAppDispatch } from '../hooks/redux';
import { setHopenitySession } from '../redux/features/auth/authSlice';
import {
  readPersistedHopenityUser,
  displayNameFromBlob,
  avatarFromBlob,
  persistHopenityUser,
  userIdFromBlob,
  subscribePersistedHopenityUser,
  type HopenityPersistedUserBlob,
} from '../services/hopenitySharedAuth';
import {
  hasShareableHopenityAccessToken,
  normalizeHopenityPersistedBlob,
} from '../services/hopenitySessionNormalize';
import { validateHopeChatAccessToken } from '../services/chatService';
import {
  canOpenHopenity,
  openHopenityBestEffort,
  openHopenityForAuthRequest,
  openPlayStore,
} from '../services/hopenityLinking';
import { PLAY_STORE_WEB_URL, HOPENITY_PACKAGE_ID } from '../constants/hopenity';
import { useT } from '../hooks/useT';
import { markAutoLoginAcked, setOwnAccount } from '../services/chatPrefs';
import { otherAccountRequested } from '../services/otherAccountSignIn';
import {
  consumePendingAuthLink,
  onAuthDeepLink,
} from '../services/authDeepLink';

import type { PublicStackNavigatorParamList } from '../types/navigators';
import {
  identifierFromBlob,
  isAccountRemoved,
  listSavedAccounts,
  removeSavedAccount,
  type SavedAccount,
} from '../services/savedAccounts';

import LangSwitch from '../components/LangSwitch';
import { signInChoices } from '../utils/signInChoices';
import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<PublicStackNavigatorParamList, 'Login'>;

const LoginScreen: React.FC<Props> = ({ navigation }) => {
  const colorss = useColors();
  const styles = useMemo(() => stylesFunc(colorss), [colorss]);
  const t = useT();
  const dispatch = useAppDispatch();

  /**
   * Read the shared MMKV vault synchronously on the first render so the
   * "Continue as {name}" card appears on the very first frame — no loading
   * spinner, no blank intermediate state. Like Facebook / Messenger showing
   * the account immediately when you open the login screen.
   */
  const [peeked, setPeeked] = useState<HopenityPersistedUserBlob | null>(() =>
    readPersistedHopenityUser(),
  );
  const [canOpenPartner, setCanOpenPartner] = useState<boolean | null>(null);
  const [continueBusy, setContinueBusy] = useState(false);

  const [saved, setSaved] = useState<SavedAccount[]>([]);
  /** The secure store answers a moment later: until then, don't flash "Sign in required". */
  const [savedRead, setSavedRead] = useState(false);
  const [sharedRemoved, setSharedRemoved] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  const peekSession = useCallback(() => {
    const next = readPersistedHopenityUser();
    setPeeked(next);
    // Accounts saved on this device (secure store) + whether the shared
    // Hopenity session belongs to an account the user removed from here.
    void listSavedAccounts()
      .then(setSaved)
      .catch(() => {})
      .finally(() => setSavedRead(true));
    const id = next ? userIdFromBlob(next) : '';
    if (id && id !== 'me') void isAccountRemoved(id).then(setSharedRemoved);
    else setSharedRemoved(false);
  }, []);

  /** The saved login is too old, or was ended somewhere else. Nothing is removed: the password opens it again. */
  const askPassword = useCallback((id: string, who: string, photo: string | null) => {
    navigation.navigate('EmailLogin', { prefill: id, account: { name: who, avatar: photo } });
  }, [navigation]);

  const onContinueSaved = useCallback(
    async (acc: SavedAccount) => {
      if (busyId) return;
      // Prefer the live shared session when it is the same account (fresher token).
      const live = normalizeHopenityPersistedBlob(peeked);
      const blob =
        live?.token && userIdFromBlob(live) === acc.userId ? live : acc.blob;
      if (!blob.token) return;
      setBusyId(acc.userId);
      try {
        const probe = await validateHopeChatAccessToken(blob.token);
        if (probe === 'unavailable') {
          Dialog.alert(t.no_internet_title, t.no_internet_body);
          return;
        }
        if (probe === 'unauthorized') {
          askPassword(acc.identifier, acc.name, acc.avatar);
          return;
        }
        markAutoLoginAcked();
        if (userIdFromBlob(live) !== acc.userId) setOwnAccount(acc.userId);
        persistHopenityUser(blob);
        dispatch(setHopenitySession({ blob }));
      } finally {
        setBusyId(null);
      }
    },
    [busyId, peeked, askPassword, dispatch, t],
  );

  const onRemoveSaved = useCallback(
    (acc: SavedAccount) => {
      Dialog.alert(t.saved_account_remove_title, t.saved_account_remove_body, [
        { text: t.cancel, style: 'cancel' },
        {
          text: t.saved_account_remove,
          style: 'destructive',
          onPress: () => {
            // Reads both lists again: the Hopenity card must go too.
            void removeSavedAccount(acc.userId).then(peekSession);
          },
        },
      ]);
    },
    [t, peekSession],
  );

  // Check Play Store availability once (async, non-blocking).
  useEffect(() => {
    void canOpenHopenity().then(setCanOpenPartner);
  }, []);

  // Re-read MMKV when the screen comes into focus (e.g., user just returned
  // from Hopenity after signing in) and recheck Play Store availability.
  useFocusEffect(
    useCallback(() => {
      peekSession();
      void canOpenHopenity().then(setCanOpenPartner);
      return undefined;
    }, [peekSession]),
  );

  // Live-sync: if Hopenity writes a new session while this screen is mounted
  // (foreground cross-app login), reflect it without requiring a focus cycle.
  useEffect(() => {
    return subscribePersistedHopenityUser(() => peekSession());
  }, [peekSession]);

  /**
   * Handle an auth handoff token that arrived via hopechat://auth?token=...
   *
   * Validates the token with the backend, persists the blob, and dispatches
   * setHopenitySession so the auth gate in App.tsx switches to the main app
   * immediately — the user never has to tap "Continue as".
   *
   * If the original deep link included a redirect (e.g. "peer/123"), that was
   * already stored in the peer-link slot by App.tsx so HomeScreen will navigate
   * there once it mounts.
   */
  const handlePendingAuthLink = useCallback(async () => {
    const authLink = consumePendingAuthLink();
    if (!authLink) return;

    const { blob } = authLink;
    const normalized = normalizeHopenityPersistedBlob(blob);
    if (!normalized?.token) return;

    // Log in immediately — no extra network round-trip needed.
    //
    // Why no validateHopeChatAccessToken() here:
    //  • The token arrived via `hopechat://auth?token=...` issued by Hopenity's
    //    live Redux session seconds ago — it is structurally valid (already checked
    //    in parseAuthDeepLink) and current.
    //  • The old validation call (a full fetchHopenityChatDirectory request) added
    //    1–2 s latency and, on slow/offline networks, returned 'unavailable' and
    //    silently dropped the auth entirely — leaving the user stuck.
    //  • Token validity is enforced at the backend on the first authenticated API
    //    call (fetchHopenityChatDirectory in ChatsContext returns 401 → clearAuth()
    //    → LoginScreen).  That is the same recovery path used everywhere else.
    //
    // Replay protection is handled upstream in parseAuthDeepLink via the `ts`
    // timestamp: links older than 5 minutes are rejected before reaching here.
    persistHopenityUser(normalized);
    markAutoLoginAcked();
    dispatch(setHopenitySession({ blob: normalized }));
  }, [dispatch]);

  // "Log in to another account": go straight to the email form. Back returns here.
  useEffect(() => {
    if (otherAccountRequested()) navigation.navigate('EmailLogin');
  }, [navigation]);

  // Consume any auth deep link that was queued before this screen mounted.
  useEffect(() => {
    void handlePendingAuthLink();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // intentionally run only on mount

  // Also handle auth deep links that arrive while this screen is already shown
  // (app is foregrounded via the deep link while LoginScreen is still visible).
  useEffect(() => {
    return onAuthDeepLink(() => {
      void handlePendingAuthLink();
    });
  }, [handlePendingAuthLink]);

  const activeBlob = peeked;
  const normalizedSession = useMemo(
    () => normalizeHopenityPersistedBlob(activeBlob),
    [activeBlob],
  );
  const sharedId = activeBlob ? userIdFromBlob(activeBlob) : '';
  // Signed in to Hopenity on this phone, and not removed from here by the user.
  const hopenityReady = hasShareableHopenityAccessToken(activeBlob) && !sharedRemoved;
  const { primaryId, others } = signInChoices(hopenityReady ? sharedId : null, saved);
  const primarySaved = saved.find(a => a.userId === primaryId) ?? null;

  const name = hopenityReady ? displayNameFromBlob(normalizedSession ?? activeBlob) : primarySaved?.name ?? '';
  const avatar = hopenityReady ? avatarFromBlob(normalizedSession ?? activeBlob) : primarySaved?.avatar ?? null;

  /**
   * First-time confirmation: validates the token against the backend before
   * logging in so the user never enters the app with a known-bad credential.
   */
  const onContinue = useCallback(async () => {
    if (!activeBlob || continueBusy) return;
    const normalized = normalizeHopenityPersistedBlob(activeBlob);
    if (!normalized?.token) return;

    setContinueBusy(true);
    try {
      const probe = await validateHopeChatAccessToken(normalized.token);
      if (probe === 'unauthorized') {
        askPassword(identifierFromBlob(normalized), name, avatar);
        return;
      }
      if (probe === 'unavailable') {
        Dialog.alert(t.no_internet_title, t.no_internet_body);
        return;
      }

      persistHopenityUser(normalized);
      markAutoLoginAcked();
      dispatch(setHopenitySession({ blob: normalized }));
    } finally {
      setContinueBusy(false);
    }
  }, [activeBlob, continueBusy, askPassword, name, avatar, dispatch, t]);

  // The text carries its own line break, so it reads the same on every phone. With very large text or a
  // very narrow screen the first line would not fit: then let it wrap by itself.
  const { width, fontScale } = useWindowDimensions();
  const subtitle = width >= 60 + 255 * fontScale ? t.login_subtitle : t.login_subtitle.replace('\n', ' ');

  // The texts fade in again in the new language instead of jumping.
  const { lang } = useLanguage();
  const reduceMotion = useReducedMotion();
  const textFade = useSharedValue(1);
  const shownLang = useRef(lang);
  useEffect(() => {
    if (shownLang.current === lang) return;
    shownLang.current = lang;
    if (reduceMotion) return;
    textFade.value = 0;
    textFade.value = withTiming(1, { duration: 320 });
  }, [lang, reduceMotion, textFade]);
  const fade = useAnimatedStyle(() => ({ opacity: textFade.value }));

  // The name goes in a different place in each language. A function, so a "$" in a name stays as it is.
  const continueAs = (who: string) => t.continue_as.replace('{name}', () => who);

  const openHopenity = () => {
    void openHopenityForAuthRequest().then(() => setTimeout(peekSession, 1200));
  };

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.topRow}>
            <LangSwitch />
          </View>
          <View style={styles.hero}>
            <View style={styles.logoWrapper}>
              <Image
                source={require('../assets/hopechat-official.png')}
                style={styles.logo}
                accessibilityIgnoresInvertColors
                accessible={false}
              />
            </View>
            <Text style={styles.title} accessibilityRole="header">{t.app_name}</Text>
            <Animated.Text style={[styles.subtitle, fade]}>{subtitle}</Animated.Text>
          </View>

          <Animated.View style={[styles.bottom, fade]}>
            {primaryId ? (
              <>
                <View style={styles.accountCard}>
                  <Avatar uri={avatar} name={name} size={48} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
                    {hopenityReady ? <Text style={styles.cardBody}>{t.signed_in_on_phone}</Text> : null}
                  </View>
                  {primarySaved ? (
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`${t.saved_account_remove} ${name}`}
                      hitSlop={10}
                      onPress={() => onRemoveSaved(primarySaved)}
                      style={styles.removeBtn}
                    >
                      <X size={16} color={colorss.textSecondary} />
                    </Pressable>
                  ) : null}
                </View>
                <Button
                  title={continueAs(name)}
                  onPress={() => (primarySaved ? onContinueSaved(primarySaved) : onContinue())}
                  loading={continueBusy || (!!primarySaved && busyId === primarySaved.userId)}
                />
                {others.length > 0 ? (
                  <View style={{ marginTop: 22 }}>
                    <Text style={styles.sectionLabel}>{t.saved_accounts_title}</Text>
                    {others.map(acc => (
                      <Pressable
                        key={acc.userId}
                        accessibilityRole="button"
                        accessibilityLabel={continueAs(acc.name)}
                        disabled={!!busyId}
                        onPress={() => onContinueSaved(acc)}
                        style={({ pressed }) => [styles.accountCard, pressed && { opacity: 0.8 }]}
                      >
                        <Avatar uri={acc.avatar} name={acc.name} size={48} />
                        <View style={{ flex: 1 }}>
                          <Text style={styles.profileName} numberOfLines={1}>{acc.name}</Text>
                          <Text style={styles.cardBody}>
                            {busyId === acc.userId ? '…' : continueAs(acc.name)}
                          </Text>
                        </View>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel={`${t.saved_account_remove} ${acc.name}`}
                          hitSlop={10}
                          onPress={() => onRemoveSaved(acc)}
                          style={styles.removeBtn}
                        >
                          <X size={16} color={colorss.textSecondary} />
                        </Pressable>
                      </Pressable>
                    ))}
                  </View>
                ) : null}
                {hopenityReady || canOpenPartner === false ? null : (
                  <Button
                    title={t.open_hopenity}
                    variant="secondary"
                    onPress={openHopenity}
                    style={styles.gap}
                  />
                )}
              </>
            ) : !savedRead ? null : (
              <>
                <View style={styles.accountCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{t.sign_in_required}</Text>
                    <Text style={styles.cardBody}>{canOpenPartner === false ? t.sign_in_instructions : t.sign_in_with_hopenity}</Text>
                  </View>
                </View>
                {canOpenPartner === false ? (
                  <Button title={t.install_from_store} onPress={() => openPlayStore()} />
                ) : (
                  <Button title={t.open_hopenity} onPress={openHopenity} />
                )}
                <Button
                  title={t.refresh_session}
                  variant="plain"
                  size="md"
                  onPress={peekSession}
                  style={styles.gap}
                />
              </>
            )}

            <Button
              title={t.login_with_email}
              variant="plain"
              size="md"
              onPress={() => navigation.navigate('EmailLogin')}
              style={styles.gap}
            />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

export default LoginScreen;

const stylesFunc = (colorss: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colorss.cardBg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  // With the row above, the logo stays 64 from the top.
  topRow: { alignItems: 'flex-end', height: 42, paddingTop: 8 },
  hero: {
    alignItems: 'center',
    paddingTop: 22,
    paddingHorizontal: 10,
    // Grows only: on a small screen it must push the buttons down, never shrink under them.
    flexGrow: 1,
  },
  logoWrapper: {
    width: 84,
    height: 84,
    borderRadius: 26,
    shadowColor: colorss.primary,
    shadowOpacity: 0.35,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 12 },
  },
  logo: { width: 84, height: 84, borderRadius: 26 },
  title: {
    fontSize: 32,
    fontWeight: '800',
    letterSpacing: -1,
    color: colorss.textPrimary,
    marginTop: 34,
  },
  subtitle: {
    fontSize: 15.5,
    lineHeight: 22,
    color: colorss.textSecondary,
    textAlign: 'center',
    marginTop: 12,
  },
  bottom: { paddingTop: 32 },
  accountCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colorss.surface,
    borderRadius: 22,
    padding: 14,
    marginBottom: 12,
  },
  profileName: {
    fontSize: 16,
    fontWeight: '700',
    color: colorss.textPrimary,
  },
  gap: { marginTop: 10 },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colorss.textSecondary,
    marginBottom: 8,
    marginLeft: 4,
  },
  removeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colorss.border,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: colorss.textPrimary,
    marginBottom: 4,
  },
  cardBody: {
    fontSize: 13,
    color: colorss.textSecondary,
    lineHeight: 19,
  },
});
