import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ActivityIndicator,
} from 'react-native';
import { useAppDispatch } from '../hooks/redux';
import { setOwnAccount } from '../services/chatPrefs';
import { setHopenitySession } from '../redux/features/auth/authSlice';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { fetchDeviceApprovalStatus } from '../services/deviceApproval';
import { persistHopenityUser, userIdFromBlob } from '../services/hopenitySharedAuth';
import { markAutoLoginAcked } from '../services/chatPrefs';
import { normalizeHopenityPersistedBlob } from '../services/hopenitySessionNormalize';
import { useColors } from '../hooks/useColors';
import { Smartphone } from 'lucide-react-native';
import { Button, NavHeader } from '../ui';
import { API_BASE_URL } from '../config/env';
import { extractLoginSessionBlob } from '../utils/extractLoginSession';

import { Dialog } from '../components/AppDialog';
const LOGIN_ENDPOINT = '/api/v1/auth/login';

type Props = NativeStackScreenProps<
  PublicStackNavigatorParamList,
  'DeviceApprovalWait'
>;

const DeviceApprovalWaitScreen: React.FC<Props> = ({ navigation, route }) => {
  const dispatch = useAppDispatch();
  const { requestToken, deviceName, expiresAt, message, approvalStatus, retryPayload } =
    route.params;
  const [status, setStatus] = useState(approvalStatus ?? 'PENDING');
  const [statusMessage, setStatusMessage] = useState(
    message ||
      'A device approval request has been sent. Approve it from one of your trusted devices, then refresh to continue.'
  );
  const [loading, setLoading] = useState(false);
  const [attemptingRetry, setAttemptingRetry] = useState(false);

  const [tick, setTick] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const expiry = expiresAt ? new Date(expiresAt).getTime() : NaN;
  const left = Number.isNaN(expiry) ? null : Math.max(0, Math.round((expiry - tick) / 1000));

  const handleRetryLogin = useCallback(async () => {
    if (!retryPayload) {
      setStatusMessage('Unable to complete login without saved credentials. Please go back and try again.');
      return;
    }

    setAttemptingRetry(true);
    try {
      const response = await fetch(`${API_BASE_URL}${LOGIN_ENDPOINT}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(retryPayload),
      });

      const json = await response.json().catch(() => null);
      const responseData = json?.responseObject ?? json;

      if (!response.ok) {
        const message =
          responseData?.message ||
          responseData?.error ||
          'Unable to complete login. Please try again.';
        setStatusMessage(message);
        return;
      }

      if (responseData?.requiresApproval && responseData?.requestToken) {
        setStatus(responseData.approvalStatus ?? 'PENDING');
        setStatusMessage(responseData.message || 'Approval is still pending. Refresh when it is approved.');
        return;
      }

      const fallbackLabel =
        (typeof retryPayload.email === 'string' && retryPayload.email) ||
        (typeof retryPayload.phoneNumber === 'string' && retryPayload.phoneNumber) ||
        'Hopenity user';
      const rawBlob = extractLoginSessionBlob(
        responseData as Record<string, unknown>,
        fallbackLabel,
      );
      const blob = normalizeHopenityPersistedBlob(rawBlob);
      if (!blob?.token) {
        setStatusMessage('Login succeeded but the server did not return a token.');
        return;
      }

      setOwnAccount(userIdFromBlob(blob));
      persistHopenityUser(blob);
      // Typing the password is the confirmation: stay signed in after a restart or an update.
      markAutoLoginAcked();
      dispatch(setHopenitySession({ blob }));
      setStatusMessage('Device approved. Signing you in...');
    } catch (error: any) {
      setStatusMessage(
        typeof error === 'string'
          ? error
          : error?.message || 'Unable to complete login. Please try again.'
      );
    } finally {
      setAttemptingRetry(false);
    }
  }, [retryPayload, dispatch]);

  const handleRefresh = async () => {
    setLoading(true);
    try {
      const response = await fetchDeviceApprovalStatus(requestToken);
      setStatus(response.status ?? 'PENDING');
      setStatusMessage(
        response.message ||
          (response.status === 'APPROVED'
            ? 'Device approved. Continue to sign in.'
            : response.status === 'DENIED'
            ? 'Device approval was denied. Please try again or contact support.'
            : 'Still waiting for approval. Refresh again after approving on your trusted device.')
      );
      if (response.status === 'APPROVED') {
        void handleRetryLogin();
      }
    } catch (error: any) {
      Dialog.alert(
        'Refresh failed',
        typeof error === 'string'
          ? error
          : error?.message || 'Unable to refresh approval status.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (status === 'APPROVED' && retryPayload && !attemptingRetry) {
      void handleRetryLogin();
    }
  }, [status, retryPayload, attemptingRetry, handleRetryLogin]);

  const colors = useColors();
  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.cardBg },
        content: { flex: 1, paddingHorizontal: 30, paddingTop: 40, alignItems: 'center' },
        iconWrap: {
          width: 96,
          height: 96,
          borderRadius: 48,
          backgroundColor: colors.primaryTint,
          alignItems: 'center',
          justifyContent: 'center',
        },
        title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: colors.textPrimary, marginTop: 20, textAlign: 'center' },
        subtitle: { color: colors.textSecondary, fontSize: 15, lineHeight: 22, marginTop: 10, textAlign: 'center' },
        strong: { color: colors.textPrimary, fontWeight: '700' },
        waiting: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 22 },
        waitingText: { fontSize: 14, color: colors.textSecondary },
        message: { color: colors.textSecondary, fontSize: 13.5, lineHeight: 19, marginTop: 14, textAlign: 'center' },
        footer: { paddingHorizontal: 20, paddingBottom: 24 },
        hint: { fontSize: 13, color: colors.textSecondary, textAlign: 'center', marginTop: 4 },
      }),
    [colors],
  );
  const statusColor =
    status === 'APPROVED' ? colors.success : status === 'DENIED' || status === 'EXPIRED' ? colors.error : colors.warning;
  const waiting = status !== 'APPROVED' && status !== 'DENIED' && status !== 'EXPIRED';
  const device = deviceName ?? 'your other device';

  return (
    <View style={styles.container}>
      <NavHeader background={colors.cardBg} onBack={() => navigation.navigate('EmailLogin')} />
      <View style={styles.content}>
        <View style={styles.iconWrap}>
          <Smartphone size={44} color={colors.primary} />
        </View>
        <Text style={styles.title}>Approve on your other phone</Text>
        <Text style={styles.subtitle}>
          We sent a request to <Text style={styles.strong}>{device}</Text>. Open Hopenity or HopeChat there and tap Yes, it's me.
        </Text>

        <View style={styles.waiting}>
          {waiting ? (
            <ActivityIndicator size="small" color={colors.primary} />
          ) : (
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: statusColor }} />
          )}
          <Text style={[styles.waitingText, !waiting && { color: statusColor, fontWeight: '700' }]}>
            {waiting
              ? left != null ? `Waiting… ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')} left` : 'Waiting…'
              : status === 'APPROVED'
              ? 'Approved'
              : status === 'DENIED'
              ? 'Denied'
              : 'Expired'}
          </Text>
        </View>
        <Text style={styles.message}>{statusMessage}</Text>
      </View>

      <SafeAreaView><View style={styles.footer}>
        <Button
          title={status === 'APPROVED' ? 'Complete sign in' : 'Refresh status'}
          onPress={status === 'APPROVED' ? handleRetryLogin : handleRefresh}
          loading={loading || attemptingRetry}
        />
        <Button
          title="I don't have that phone"
          variant="plain"
          size="md"
          onPress={() => navigation.navigate('EmailLogin')}
          disabled={loading}
          style={{ marginTop: 6 }}
        />
        <Text style={styles.hint}>We'll verify you by email instead</Text>
      </View></SafeAreaView>
    </View>
  );
};

export default DeviceApprovalWaitScreen;
