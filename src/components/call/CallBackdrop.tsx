import React from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';

/** Blurred photo when we have one, otherwise a flat themed colour. Always dimmed so white text passes contrast. */
const CallBackdrop: React.FC<{ avatarUrl?: string | null }> = ({ avatarUrl }) => {
  const colors = useColors();
  return (
    <>
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          blurRadius={40}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.primaryStrong }]} />
      )}
      <View style={[StyleSheet.absoluteFill, styles.dim]} />
    </>
  );
};

const styles = StyleSheet.create({ dim: { backgroundColor: 'rgba(0,0,0,0.45)' } });
export default CallBackdrop;
