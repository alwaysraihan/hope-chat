import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { DANGER } from '../../ui/tokens';

export const CALL_RED = DANGER;
export const CALL_GREEN = '#1FB37A';
export const CALL_GLASS = 'rgba(255,255,255,0.18)';
const DARK_ICON = '#1B1B1F';

/** Set by CallControlsBar: the size that fits its row. Null outside a bar. */
export const CallButtonSize = React.createContext<number | null>(null);

type Props = {
  /** Render function so the icon can pick its colour from the active state. */
  icon: (color: string) => React.ReactNode;
  label?: string;
  onPress?: () => void;
  /** Active toggle: white fill with a dark icon. */
  active?: boolean;
  /** 'end' = red, 'accept' = green. */
  tone?: 'glass' | 'end' | 'accept';
  disabled?: boolean;
  size?: number;
  accessibilityLabel?: string;
};

/** Round glass call control (64px by default) with an optional 12px label underneath. */
const CallButton: React.FC<Props> = ({
  icon,
  label,
  onPress,
  active = false,
  tone = 'glass',
  disabled = false,
  size: sizeProp,
  accessibilityLabel,
}) => {
  const fitted = React.useContext(CallButtonSize);
  const size = sizeProp ?? fitted ?? 64;
  const bg =
    tone === 'end'
      ? CALL_RED
      : tone === 'accept'
      ? CALL_GREEN
      : active
      ? '#FFFFFF'
      : CALL_GLASS;
  const iconColor =
    tone === 'glass' && active
      ? DARK_ICON
      : disabled
      ? 'rgba(255,255,255,0.4)'
      : '#FFFFFF';
  return (
    <View style={[styles.item, fitted != null && label ? styles.slot : { minWidth: label ? 64 : size }]}>
      <TouchableOpacity
        activeOpacity={0.8}
        onPress={onPress}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected: active, disabled }}
        style={[
          styles.btn,
          { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        ]}
      >
        {icon(iconColor)}
      </TouchableOpacity>
      {label ? (
        <Text
          style={styles.label}
          numberOfLines={2}
          adjustsFontSizeToFit
          minimumFontScale={0.7}
          maxFontSizeMultiplier={1.2}
        >
          {label}
        </Text>
      ) : null}
    </View>
  );
};

const styles = StyleSheet.create({
  item: { alignItems: 'center', gap: 8 },
  // In a bar every button gets an equal share, so a long label wraps inside it.
  slot: { flex: 1, minWidth: 0 },
  btn: { justifyContent: 'center', alignItems: 'center' },
  label: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '500', textAlign: 'center' },
});

export default CallButton;
