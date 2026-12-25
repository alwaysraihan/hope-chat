import React from 'react';
import { Text, View, type StyleProp, type TextStyle } from 'react-native';
import { MapPin, Navigation, UserRoundSearch } from 'lucide-react-native';
import { isLocationRequest, locationLabel, parseLocationText } from '../../services/location/geo';
import { visibleText } from '../../services/visibleText';
import { useColors } from '../../context/ThemeContext';

/**
 * One message as a line of text, for quotes, pins and lists. A location gets the app's own icon in front:
 * the message itself starts with an emoji pin, which older app versions need and which is never shown.
 * `children`: what to show for any other message.
 */
export default function PlaceText({ source, children, style, numberOfLines, iconColor, maxFontSizeMultiplier }: {
  source: string | null | undefined; children?: React.ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number; iconColor?: string; maxFontSizeMultiplier?: number;
}) {
  const c = useColors();
  const text = String(source ?? '').trim();
  const line = (body: React.ReactNode, extra?: TextStyle) => (
    <Text style={[style, extra]} numberOfLines={numberOfLines} maxFontSizeMultiplier={maxFontSizeMultiplier}>{body}</Text>
  );
  if (locationLabel(text) == null) return line(children ?? visibleText(text));
  const Icon = isLocationRequest(text) ? UserRoundSearch : parseLocationText(text)?.live ? Navigation : MapPin;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <Icon size={15} color={iconColor ?? c.primary} strokeWidth={2.4} />
      {line(visibleText(text), { flexShrink: 1 })}
    </View>
  );
}
