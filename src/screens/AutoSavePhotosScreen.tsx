import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Group, NavHeader, Row } from '../ui';
import { useColors } from '../hooks/useColors';
import { getAutoSavePhotos, setAutoSavePhotos } from '../services/chatPrefs';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken } from '../redux/features/auth/authSlice';
import { patchUserSettings } from '../services/userSettingsService';

const AutoSavePhotosScreen = ({ navigation }: { navigation: any }) => {
  const colorss = useColors();
  const token = useAppSelector(selectAuthToken);
  const [enabled, setEnabled] = useState(() => getAutoSavePhotos());

  const styles = useMemo(() => StyleSheet.create({
    screen: { flex: 1, backgroundColor: colorss.background },
    hint: { fontSize: 13, color: colorss.textSecondary, marginHorizontal: 30, marginTop: 10, lineHeight: 18 },
  }), [colorss]);

  const handleToggle = (value: boolean) => {
    setEnabled(value);
    setAutoSavePhotos(value);
    if (token) patchUserSettings({ autoSavePhotos: value }, token);
  };

  return (
    <View style={styles.screen}>
      <NavHeader title="Auto-save photos" onBack={() => navigation.goBack()} />
      <View style={{ height: 16 }} />
      <Group>
        <Row
          first
          title="Save photos that you receive"
          subtitle={
            enabled
              ? 'Photos you receive will be automatically saved to your device gallery.'
              : 'Photos are not auto-saved. You can still download them manually by long-pressing an image.'
          }
          toggle={{ value: enabled, onChange: handleToggle }}
        />
      </Group>
      <Text style={styles.hint}>
        You can always download individual photos by long-pressing an image in any chat.
      </Text>
    </View>
  );
};

export default AutoSavePhotosScreen;
