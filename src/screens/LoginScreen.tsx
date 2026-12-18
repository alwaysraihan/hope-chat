import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useColors } from '../hooks/useColors';
import {
  View,
  Text,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Image,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useFocusEffect } from '@react-navigation/native';

import { AppColors } from '../context/ThemeContext';
import { Avatar, Button } from '../ui';
import { useAppDispatch } from '../hooks/redux';
import { setHopenitySession } from '../redux/features/auth/authSlice';
import {
  readPersistedHopenityUser,
  displayNameFromBlob,
  avatarFromBlob,
  persistHopenityUser,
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
import { markAutoLoginAcked } from '../services/chatPrefs';
import {
  consumePendingAuthLink,
  onAuthDeepLink,
} from '../services/authDeepLink';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<Record<string, undefined>, 'Login'>;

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

  const peekSession = useCallback(() => {
    setPeeked(readPersistedHopenityUser());
  }, []);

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
  const canContinueWithShare = hasShareableHopenityAccessToken(activeBlob);

  const name = displayNameFromBlob(normalizedSession ?? activeBlob);
  const avatar = avatarFromBlob(normalizedSession ?? activeBlob);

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
        Dialog.alert(t.session_expired_title, t.session_expired_body);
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
  }, [activeBlob, continueBusy, dispatch, t]);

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
            <Text style={styles.subtitle}>{t.login_subtitle}</Text>
          </View>

          <View style={styles.bottom}>
            {canContinueWithShare ? (
              <>
                <View style={styles.accountCard}>
                  <Avatar uri={avatar} name={name} size={48} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.profileName} numberOfLines={1}>{name}</Text>
                    <Text style={styles.cardBody}>{t.signed_in_on_phone}</Text>
                  </View>
                </View>
                <Button
                  title={`${t.continue_as} ${name}`}
                  onPress={onContinue}
                  loading={continueBusy}
                />
                <Button
                  title={t.refresh_session}
                  variant="plain"
                  size="md"
                  onPress={peekSession}
                  disabled={continueBusy}
                  style={styles.gap}
                />
              </>
            ) : (
              <>
                <View style={styles.accountCard}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>{t.sign_in_required}</Text>
                    <Text style={styles.cardBody}>{t.sign_in_instructions}</Text>
                  </View>
                </View>
                {canOpenPartner === false ? (
                  <Button title={t.install_from_store} onPress={() => openPlayStore()} />
                ) : (
                  <>
                    <Button
                      title={t.open_hopenity}
                      onPress={() =>
                        openHopenityForAuthRequest().then(() =>
                          setTimeout(peekSession, 1200),
                        )
                      }
                    />
                    <Button
                      title={t.get_from_store}
                      variant="secondary"
                      onPress={() => openPlayStore()}
                      style={styles.gap}
                    />
                  </>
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
          </View>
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
  hero: {
    alignItems: 'center',
    paddingTop: 64,
    paddingHorizontal: 10,
    flex: 1,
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
    marginTop: 22,
  },
  subtitle: {
    fontSize: 15.5,
    lineHeight: 22,
    color: colorss.textSecondary,
    textAlign: 'center',
    marginTop: 6,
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
