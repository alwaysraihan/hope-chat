import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';
import { PublicStackNavigatorParamList } from '../types/navigators';
import { AppColors } from '../context/ThemeContext';
import { useColors } from '../hooks/useColors';
import { Button, NavHeader } from '../ui';
import { useAppDispatch } from '../hooks/redux';
import { setOwnAccount } from '../services/chatPrefs';
import { setHopenitySession } from '../redux/features/auth/authSlice';
import { persistHopenityUser, userIdFromBlob } from '../services/hopenitySharedAuth';
import { markAutoLoginAcked } from '../services/chatPrefs';
import { normalizeHopenityPersistedBlob } from '../services/hopenitySessionNormalize';
import { API_BASE_URL } from '../config/env';
import { extractLoginSessionBlob } from '../utils/extractLoginSession';

import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<
  PublicStackNavigatorParamList,
  'EmailLogin'
>;

const LOGIN_ENDPOINT = '/api/v1/auth/login';

const EmailLoginScreen: React.FC<Props> = ({ navigation, route }) => {
  const colorss = useColors();
  const styles = useMemo(() => stylesFunc(colorss), [colorss]);
  const dispatch = useAppDispatch();
  const [identifier, setIdentifier] = useState(route.params?.prefill ?? '');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const normalizePhone = (value: string): string | null => {
    const digits = value.replace(/\D+/g, '');
    if (digits.length < 10 || digits.length > 15) return null;
    return digits;
  };

  const handleLogin = async () => {
    const trimmedIdentifier = identifier.trim();
    const trimmedPassword = password.trim();

    if (!trimmedIdentifier || !trimmedPassword) {
      Dialog.alert(
        'Login required',
        'Please enter both email/phone and password.',
      );
      return;
    }

    setLoading(true);

    try {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      const payload: {
        email?: string;
        phoneNumber?: string;
        password: string;
      } = {
        password: trimmedPassword,
      };

      if (emailRegex.test(trimmedIdentifier)) {
        payload.email = trimmedIdentifier;
      } else {
        const cleanPhone = normalizePhone(trimmedIdentifier);
        if (!cleanPhone) {
          Dialog.alert(
            'Invalid phone',
            'Enter a valid phone number, for example 01XXXXXXXXX.',
          );
          return;
        }
        payload.phoneNumber = cleanPhone;
      }

      const response = await fetch(`${API_BASE_URL}${LOGIN_ENDPOINT}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await response.json().catch(() => null);
      const responseData = json?.responseObject ?? json;

      if (!response.ok) {
        const message =
          responseData?.message ||
          responseData?.error ||
          'Unable to log in. Please check your credentials.';
        Dialog.alert('Login failed', message);
        return;
      }

      if (responseData?.requiresApproval && responseData?.requestToken) {
        navigation.navigate('DeviceApprovalWait', {
          requestToken: responseData.requestToken,
          deviceName: responseData.deviceName,
          expiresAt: responseData.expiresAt,
          message: responseData.message,
          approvalStatus: responseData.approvalStatus,
          retryPayload: payload,
        });
        return;
      }

      const rawBlob = extractLoginSessionBlob(
        responseData as Record<string, unknown>,
        trimmedIdentifier,
      );
      const blob = normalizeHopenityPersistedBlob(rawBlob);
      if (!blob?.token) {
        Dialog.alert(
          'Login failed',
          'No login token was returned by the server.',
        );
        return;
      }

      setOwnAccount(userIdFromBlob(blob));
      persistHopenityUser(blob);
      // Typing the password is the confirmation: stay signed in after a restart or an update.
      markAutoLoginAcked();
      dispatch(setHopenitySession({ blob }));
    } catch (error: any) {
      Dialog.alert(
        'Login error',
        typeof error === 'string'
          ? error
          : error?.message || 'Unable to reach the login server.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <NavHeader onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Login with email or phone</Text>
          <Text style={styles.subtitle}>
            Enter your email address or phone number and password to continue.
          </Text>

          <View style={styles.form}>
            <TextInput
              style={styles.input}
              placeholder="Email or phone number"
              placeholderTextColor={colorss.textSecondary}
              value={identifier}
              onChangeText={setIdentifier}
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              editable={!loading}
            />
            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={colorss.textSecondary}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
              autoCapitalize="none"
              editable={!loading}
            />
          </View>

          <Button title="Log in" onPress={handleLogin} loading={loading} />

          <Button
            title="Back to Hopenity login"
            variant="plain"
            size="md"
            onPress={() => navigation.goBack()}
            disabled={loading}
            style={{ marginTop: 10 }}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default EmailLoginScreen;

const stylesFunc = (colorss: AppColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colorss.cardBg,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 32,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -1,
    color: colorss.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    color: colorss.textSecondary,
    fontSize: 15,
    lineHeight: 21,
    marginBottom: 28,
  },
  form: {
    gap: 12,
    marginBottom: 20,
  },
  input: {
    backgroundColor: colorss.surface,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: Platform.OS === 'ios' ? 15 : 12,
    fontSize: 16,
    color: colorss.textPrimary,
  },
});
