/**
 * A call in the thread: what happened, how long, and one clear button. Used for one-to-one calls and group calls,
 * so both look the same. A missed call from today swings its phone twice; a call going on now sends out waves.
 */
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Phone, Video } from 'lucide-react-native';
import { useAppTheme } from '../../context/ThemeContext';
import { IconTile } from '../../ui/IconTile';
import { Press, Swing, Waves } from '../../ui/motion';
import { CallIcon, callVisual, type CallMedia, type CallOutcome } from './callVisual';

const DAY = 24 * 60 * 60 * 1000;

type Props = {
  outcome: CallOutcome;
  media: CallMedia;
  title: string;
  subtitle?: string;
  at?: Date | number | string;
  /** The call is going on now. */
  live?: boolean;
  action?: { label: string; accessibilityLabel: string; onPress: () => void } | null;
};

export default function CallCard({ outcome, media, title, subtitle, at, live, action }: Props) {
  const { colors, isDark } = useAppTheme();
  const missed = outcome === 'missed';
  const [fresh] = React.useState(() => missed && !!at && Date.now() - new Date(at).getTime() < DAY);
  // The tile is always the deeper shade: the white icon must stay readable on it in dark mode too.
  const tile = live ? '#1FB37A' : callVisual(outcome, media, false).color;
  const accent = live ? '#FFFFFF' : isDark ? colors.primary : colors.primaryStrong;
  const ActionIcon = media === 'video' ? Video : Phone;
  return (
    <View style={[styles.card, { backgroundColor: colors.cardBg, borderColor: colors.border }]}>
      <View style={styles.top} accessible accessibilityLabel={[title, subtitle].filter(Boolean).join(', ')}>
        <View style={styles.tile}>
          {live ? <Waves size={44} color={tile} times={8} /> : null}
          <IconTile color={tile} size={44} round={22}>
            <Swing active={fresh}>
              <CallIcon outcome={outcome} media={media} size={21} strokeWidth={2.2} color="#FFFFFF" isDark={isDark} />
            </Swing>
          </IconTile>
        </View>
        <View style={styles.text}>
          <Text style={[styles.title, { color: missed ? callVisual('missed', media, isDark).color : colors.textPrimary }]} maxFontSizeMultiplier={1.3}>{title}</Text>
          {subtitle ? <Text style={[styles.sub, { color: colors.textSecondary }]} maxFontSizeMultiplier={1.3} numberOfLines={2}>{subtitle}</Text> : null}
        </View>
      </View>
      {action ? (
        <Press
          feel="light"
          accessibilityRole="button"
          accessibilityLabel={action.accessibilityLabel}
          hitSlop={4}
          onPress={() => action.onPress()}
          style={[styles.action, { backgroundColor: live ? '#14895C' : colors.primaryTint }]}
        >
          <ActionIcon size={17} strokeWidth={2.4} color={accent} accessible={false} />
          <Text style={[styles.actionText, { color: accent }]}>{action.label}</Text>
        </Press>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { width: 240, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, padding: 12, gap: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  tile: { width: 44, height: 44 },
  text: { flex: 1 },
  title: { fontSize: 15.5, fontWeight: '700', lineHeight: 20 },
  sub: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  action: { minHeight: 40, borderRadius: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7 },
  actionText: { fontSize: 15, fontWeight: '700' },
});
