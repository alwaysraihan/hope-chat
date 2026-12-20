import React from 'react';
import { Pressable } from 'react-native';

/** 44pt icon button that sits at the right edge of a text field. */
export function PressableIcon({ icon, label, onPress }: { icon: React.ReactNode; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4} style={{ position: 'absolute', right: 2, width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      {icon}
    </Pressable>
  );
}
