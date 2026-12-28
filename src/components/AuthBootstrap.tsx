import { useCallback, useEffect, useRef } from 'react';
import { AppState, Platform } from 'react-native';
import { useAppDispatch, useAppSelector } from '../hooks/redux';
import { usePageAccessGuard } from '../hooks/usePageAccessGuard';
import {
  clearAuth,
  selectHopeChatLoggedIn,
  selectAuthToken,
  selectHopenityProfile,
  setFreshProfile,
  setHopenitySession,
} from '../redux/features/auth/authSlice';
import {
  readPersistedHopenityUser,
  subscribePersistedHopenityUser,
  userIdFromBlob,
} from '../services/hopenitySharedAuth';
import { normalizeHopenityPersistedBlob } from '../services/hopenitySessionNormalize';
import { getOwnAccount, isAutoLoginAcked } from '../services/chatPrefs';
import { isRefused, refreshOwnSession, sessionToRestore } from '../services/ownSession';
import { syncNotificationSharedStore } from '../services/notifications/notificationShared';
import { fetchAccountProfile, savedAccountProfile } from '../services/accountProfile';
import { saveAccountFromBlob, savedBlobFor } from '../services/savedAccounts';
import { getLockScreenPreviews } from '../services/v2/notifPrefs';
import { clearOtherAccountRequest, otherAccountRequested } from '../services/otherAccountSignIn';

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Structural JWT check: 3 non-empty base64url segments, token ≥ 36 chars. */
function isStructurallyValidJwt(token: string | null | undefined): boolean {
  if (typeof token !== 'string') return false;
  const t = token.trim();
  if (t.length < 36) return false;
  const parts = t.split('.');
  return parts.length === 3 && parts[0].length >= 4 && parts[1].length >= 4;
}

/** What Hopenity holds now, when it is a usable login. */
function readHopenity() {
  const blob = normalizeHopenityPersistedBlob(readPersistedHopenityUser());
  return blob && isStructurallyValidJwt(blob.token) ? blob : null;
}

const followsHopenity = () => !getOwnAccount() && isAutoLoginAcked();

/** Hopenity rewriting its store looks empty for an instant: a login is gone only when it still is after this long. */
const GONE_MS = 2000;

// ── Component ──────────────────────────────────────────────────────────────────

/**
 * AuthBootstrap — Messenger-like session synchronisation.
 *
 * Behaviour:
 *   • FIRST TIME: LoginScreen shows "Continue as {name}" — user must tap once.
 *     The tap calls markAutoLoginAcked() so every subsequent cold-start skips
 *     the login screen entirely.
 *   • AFTER ACK: cold-start auto-logins directly to the chat list.
 *   • LOGOUT: forgetSession() is called → next cold-start shows the
 *     "Continue as {name}" card again.
 *   • Following Hopenity: a log out there logs HopeChat out too. An account chosen in HopeChat
 *     (email login, other saved account) is independent: nothing Hopenity does replaces or ends it.
 *
 * Sync mechanisms:
 *   iOS    — App Group shared MMKV + NSDistributedNotificationCenter (real-time).
 *   Android — ContentProvider query (instant read) + AppState foreground listener
 *             (cross-process — catches Hopenity login/logout/token-refresh while
 *             HopeChat was backgrounded). MMKV within-process listener covers
 *             deep-link auth writes in the same process.
 */
const AuthBootstrap = () => {
  usePageAccessGuard();
  const dispatch = useAppDispatch();
  const loggedIn = useAppSelector(selectHopeChatLoggedIn);
  const profile = useAppSelector(selectHopenityProfile);
  const sessionBlob = useAppSelector(s => s.auth.hopenityBlob);
  const rawNseId = loggedIn ? String(profile?.userId ?? '').trim() : '';
  const nseUserId = rawNseId === 'me' ? '' : rawNseId;

  // Share our user id with the iOS Notification Service Extension (see
  // notificationShared.ts); cleared on logout. Empty at start only means the
  // login has not loaded yet: it must not wipe what the extension needs.
  const sharedOnce = useRef(false);
  useEffect(() => {
    if (!nseUserId && !sharedOnce.current) return;
    sharedOnce.current = true;
    void syncNotificationSharedStore(nseUserId, getLockScreenPreviews());
  }, [nseUserId]);

  // The saved Hopenity copy can miss the photo or hold an old one: ask the server on sign-in and when the app returns.
  const token = useAppSelector(selectAuthToken);
  useEffect(() => {
    if (!token || !nseUserId) return undefined;
    let live = true;
    let asked = 0;
    const saved = savedAccountProfile(nseUserId);
    if (saved) dispatch(setFreshProfile(saved));
    const refresh = () => {
      if (Date.now() - asked < 60_000) return;
      asked = Date.now();
      void fetchAccountProfile(token, nseUserId).then(p => { if (live && p) dispatch(setFreshProfile(p)); });
    };
    refresh();
    const sub = AppState.addEventListener('change', s => { if (s === 'active') refresh(); });
    return () => { live = false; sub.remove(); };
  }, [token, nseUserId, dispatch]);

  // Signed in again, by any route: "another account" is settled.
  useEffect(() => {
    if (loggedIn) clearOtherAccountRequest();
  }, [loggedIn]);

  // Remember this account on the device (secure store) so the login screen can
  // offer "Continue as {name}" after logout. Re-runs on token refresh.
  useEffect(() => {
    if (!loggedIn || !sessionBlob) return;
    refreshOwnSession(sessionBlob);
    saveAccountFromBlob(sessionBlob).catch(() => undefined); // saved again on the next start
  }, [loggedIn, sessionBlob]);

  // ── Cold-start auto-login ──────────────────────────────────────────────────
  // Runs exactly once on mount.
  // Only auto-logins if the user has already confirmed "Continue as {name}"
  // at least once.  First-time users see LoginScreen where they tap the button;
  // that tap calls markAutoLoginAcked() so every subsequent start is instant.
  useEffect(() => {
    if (loggedIn) return;
    const last = sessionToRestore();
    if (isStructurallyValidJwt(last?.token)) {
      dispatch(setHopenitySession({ blob: last! }));
      return;
    }
    const own = getOwnAccount();
    if (own) {
      // Chosen here before HopeChat kept its own copy: the secure store still has it. Never Hopenity's instead.
      void savedBlobFor(own).then(saved => {
        const blob = normalizeHopenityPersistedBlob(saved);
        if (getOwnAccount() === own && isStructurallyValidJwt(blob?.token) && !isRefused(blob!.token!)) dispatch(setHopenitySession({ blob: blob! }));
      });
    }
    // Otherwise the first time, or logged out: LoginScreen shows the accounts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // mount only — explicit logout stays logged-out until next foreground or restart

  // ── Live-sync while signed in ──────────────────────────────────────────────
  // iOS:     NSDistributedNotificationCenter fires the moment Hopenity writes
  //          the shared MMKV key — token refreshes and Hopenity logouts propagate
  //          to HopeChat instantly, even while both apps are in the foreground.
  // Android: fires only within-process (deep-link auth writes).  Cross-process
  //          sync is handled by the AppState listener below.
  const goneTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const checkGone = useCallback(() => {
    if (goneTimer.current) clearTimeout(goneTimer.current);
    goneTimer.current = setTimeout(() => {
      if (followsHopenity() && !readHopenity()) dispatch(clearAuth());
    }, GONE_MS);
  }, [dispatch]);
  useEffect(() => () => { if (goneTimer.current) clearTimeout(goneTimer.current); }, [loggedIn]);

  useEffect(() => {
    if (!loggedIn) return undefined;
    return subscribePersistedHopenityUser(raw => {
      const blob = normalizeHopenityPersistedBlob(raw);
      const own = getOwnAccount();
      // Hopenity changed, but this account was chosen here.
      if (own ? userIdFromBlob(blob) !== own : !isAutoLoginAcked()) return;
      const hasToken =
        !!blob?.token &&
        typeof blob.token === 'string' &&
        blob.token.trim().length > 0;
      if (!hasToken) {
        checkGone();
        return;
      }
      dispatch(setHopenitySession({ blob }));
    });
  }, [loggedIn, dispatch, checkGone]);

  // ── Live auto-login while on LoginScreen ──────────────────────────────────
  // Handles the case where HopeChat's LoginScreen is open and Hopenity logs in.
  // iOS: real-time via NSDistributedNotificationCenter.
  // Android: fires on deep-link writes; AppState covers the foreground path.
  useEffect(() => {
    if (loggedIn) return undefined;
    return subscribePersistedHopenityUser(raw => {
      // Someone is typing another account: Hopenity refreshing its token must not sign the old one back in.
      if (otherAccountRequested()) return;
      // Nor after a log out, or while an account chosen here is being opened: then the person picks one by a tap.
      if (!followsHopenity()) return;
      const blob = normalizeHopenityPersistedBlob(raw);
      if (!isStructurallyValidJwt(blob?.token) || isRefused(blob!.token!)) return;
      dispatch(setHopenitySession({ blob: blob! }));
    });
  }, [loggedIn, dispatch]);

  // ── Android foreground sync ────────────────────────────────────────────────
  // On Android, MMKV's addOnValueChangedListener only fires within the same
  // process.  When the user switches from Hopenity back to HopeChat, re-read
  // the ContentProvider so cross-process changes (Hopenity login, logout, token
  // refresh) propagate instantly — no restart needed.
  useEffect(() => {
    if (Platform.OS !== 'android') return;

    const sub = AppState.addEventListener('change', nextState => {
      if (nextState !== 'active' || !followsHopenity()) return;
      // AppState.addEventListener only fires on CHANGES (background→foreground),
      // not on the initial 'active' state at mount — so no guard needed.
      const blob = readHopenity();
      const hasFreshToken = blob !== null && !isRefused(blob.token!);

      if (loggedIn && !blob) {
        // Hopenity logged out while HopeChat was backgrounded.
        checkGone();
      } else if (!loggedIn && hasFreshToken) {
        // Hopenity is logged in AND user has already confirmed once — restore
        // the session immediately when they foreground back to HopeChat.
        // If the user explicitly logged out (ack cleared), we do NOT auto-login
        // here — they need to go to LoginScreen and confirm again.
        dispatch(setHopenitySession({ blob: blob! }));
      }
      // "still logged in" — no action needed.  iOS token refreshes propagate
      // via the NSDistributedNotificationCenter live-sync subscription above.
      // Android token refreshes are caught by API 401 → sessionRefused(), which takes the newer one.
    });

    return () => sub.remove();
  // Re-register when loggedIn changes so the closure captures the current value.
  }, [loggedIn, dispatch, checkGone]);

  return null;
};

export default AuthBootstrap;
