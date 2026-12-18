import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useColors } from '../../context/ThemeContext';
import { Row } from '../../ui';

/** A Row with a round tick on the right. The tick is a shape, so the choice never relies on colour alone. */
export default function RadioRow({ title, subtitle, on, first, onPress }: { title: string; subtitle?: string; on: boolean; first?: boolean; onPress: () => void }) {
  const c = useColors();
  return (
    <Row
      first={first}
      title={title}
      subtitle={subtitle}
      chevron={false}
      onPress={onPress}
      right={
        <View accessibilityLabel={on ? 'Selected' : 'Not selected'} style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: on ? c.primaryStrong : c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent' }}>
          {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
        </View>
      }
    />
  );
}
