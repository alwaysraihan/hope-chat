import React from 'react';
import { View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Group, Row } from '../../ui';

/** Radio circle (prototype .rd): a filled disc with a check, so selection is a shape, not only colour. */
export function RadioMark({ on }: { on: boolean }) {
  const c = useColors();
  return (
    <View
      accessibilityLabel={on ? 'Selected' : 'Not selected'}
      style={{ width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 0 : 1.5, borderColor: c.textTertiary, backgroundColor: on ? c.primaryStrong : 'transparent' }}
    >
      {on ? <Check size={14} color="#fff" strokeWidth={3} /> : null}
    </View>
  );
}

/** Single-choice list (radio rows). */
export function Choice<T extends string | number>({ options, value, onChange }: {
  options: { id: T; title: string; sub?: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <Group>
      {options.map((o, i) => (
        <Row key={String(o.id)} first={i === 0} title={o.title} subtitle={o.sub} chevron={false} onPress={() => onChange(o.id)} right={<RadioMark on={value === o.id} />} />
      ))}
    </Group>
  );
}
