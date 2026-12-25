import React, { useMemo, useState } from 'react';
import {
  Text,
  TextInput,
  StyleSheet,
  View,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { NativeStackScreenProps } from '@react-navigation/native-stack';

import { useColors } from '../hooks/useColors';
import { Button, NavHeader } from '../ui';

type Props = NativeStackScreenProps<Record<string, undefined>, 'ForgotPassword'>;

interface InputProps {
  placeholder: string;
  secureTextEntry?: boolean;
  value: string;
  onChangeText: (text: string) => void;
  keyboardType?: 'default' | 'email-address' | 'phone-pad';
}

const AppInput: React.FC<InputProps & { styles: any; placeholderColor: string }> = ({
  placeholder,
  secureTextEntry = false,
  value,
  onChangeText,
  keyboardType = 'default',
  styles,
  placeholderColor,
}) => (
  <TextInput
    style={styles.input}
    placeholder={placeholder}
    placeholderTextColor={placeholderColor}
    secureTextEntry={secureTextEntry}
    value={value}
    onChangeText={onChangeText}
    keyboardType={keyboardType}
    autoCapitalize="none"
  />
);

const ForgotPassword: React.FC<Props> = ({ navigation }) => {
  const colorss = useColors();
  const [mobile, setMobile] = useState('');
  const styles = useMemo(
    () =>
      StyleSheet.create({
        container: { flex: 1, backgroundColor: colorss.cardBg },
        content: { flexGrow: 1, paddingHorizontal: 20, paddingTop: 24, paddingBottom: 32 },
        title: { color: colorss.textPrimary, fontSize: 28, fontWeight: '800', letterSpacing: -1, marginBottom: 8 },
        subtitle: { color: colorss.textSecondary, fontSize: 15, marginBottom: 24 },
        input: {
          backgroundColor: colorss.surface,
          borderRadius: 12,
          paddingHorizontal: 16,
          paddingVertical: Platform.OS === 'ios' ? 15 : 12,
          fontSize: 16,
          color: colorss.textPrimary,
        },
      }),
    [colorss],
  );

  return (
    <View style={styles.container}>
      <NavHeader title="Reset Password" background={colorss.cardBg} onBack={() => navigation.goBack()} />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>Find your account</Text>
          <Text style={styles.subtitle}>Enter your mobile number.</Text>

          <AppInput
            styles={styles}
            placeholderColor={colorss.textTertiary}
            placeholder="Mobile number"
            value={mobile}
            onChangeText={setMobile}
            keyboardType="phone-pad"
          />

          <Button title="Continue" style={{ marginTop: 16 }} />
          <Button title="Search by email address instead" variant="plain" size="md" style={{ marginTop: 10 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
};

export default ForgotPassword;
