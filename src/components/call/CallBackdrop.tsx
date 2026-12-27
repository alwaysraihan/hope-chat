import React from 'react';
import LinearGradient from 'react-native-linear-gradient';
import { Image, StyleSheet, View } from 'react-native';
import { useColors } from '../../context/ThemeContext';

/** Blurred photo when we have one, otherwise a flat themed colour. Always dimmed so white text passes contrast. */
const CallBackdrop: React.FC<{ avatarUrl?: string | null }> = ({ avatarUrl }) => {
  const colors = useColors();
  return (
    <>
      {/* Always underneath, so a photo that does not load never leaves a black screen. */}
      <LinearGradient colors={['#B45309', colors.primaryStrong]} style={StyleSheet.absoluteFill} />
      {avatarUrl ? (
        <Image
          source={{ uri: avatarUrl }}
          blurRadius={40}
          style={StyleSheet.absoluteFill}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
      ) : null}
      {/* A photo can be any brightness, so it is dimmed more than the plain gradient. */}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: avatarUrl ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.12)' }]} />
    </>
  );
};

export default CallBackdrop;
