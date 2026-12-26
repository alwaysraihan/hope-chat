/**
 * HopeChat 2.0 UI kit. Shared building blocks that mirror the prototype
 * (UIUX-Redesign/prototype/apps/hopechat.*): glass headers, large titles,
 * search field, filter chips, grouped rows, pill buttons, avatars.
 *
 * All components read colors from useColors() so they follow dark mode.
 */
import FastImage from '@d11/react-native-fast-image';
import { otherCdnUrl } from '../utils/cdn';
import React, { useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Pressable,
  StyleProp,
  Switch,
  Text,
  TextInput,
  TextInputProps,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft, ChevronRight, Search, type LucideIcon } from 'lucide-react-native';
import { useAppTheme, useColors } from '../context/ThemeContext';
import { ONLINE, radius, type } from './tokens';
import { useT } from '../hooks/useT';
import Animated, { useAnimatedStyle } from 'react-native-reanimated';
import { IconTile } from './IconTile';
import { Bump, Pop, Press, usePressValue } from './motion';
import { haptic } from './haptics';
import { BrandBar } from './BrandBar';

export * from './tokens';
export { IconTile } from './IconTile';
export { BrandBar, BrandGlow } from './BrandBar';
export { Press, Pop, Waves } from './motion';
export { haptic } from './haptics';

/* ─── Headers ─────────────────────────────────────────────────────────────── */

/** Tab-root header: large white title on the pink bar, with an optional right slot. */
export function LargeTitleHeader({
  title,
  right,
  children,
  plain,
  sheet,
}: {
  title: string;
  right?: React.ReactNode;
  /** Rendered under the title row (e.g. SearchField, ChipRow). */
  children?: React.ReactNode;
  /** See-through, for a tab that draws its own picture behind the title. */
  plain?: boolean;
  /** Colour of the page under the pink bar, when it is not the usual one. */
  sheet?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const body = (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 12, minHeight: 46 }}>
        <Text style={[type.largeTitle, { color: c.textPrimary, flex: 1 }]} numberOfLines={1} accessibilityRole="header">
          {title}
        </Text>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>{right}</View> : null}
      </View>
      {children ? <View style={{ paddingTop: 8 }}>{children}</View> : null}
    </>
  );
  return plain ? <View style={{ paddingTop: insets.top + 6 }}>{body}</View> : <BrandBar sheet={sheet}>{body}</BrandBar>;
}

/**
 * Pushed-screen header (prototype THDR on grouped pages): back chevron,
 * centred title, right slot; same surface as the page, no rule. Pass `left`
 * to replace the centred title with a leading block (avatar + name).
 */
export function NavHeader({
  title,
  subtitle,
  onBack,
  right,
  left,
  transparent,
  background,
}: {
  title?: string;
  subtitle?: string;
  onBack?: () => void;
  right?: React.ReactNode;
  /** Replaces the title block (e.g. avatar + name in a thread). */
  left?: React.ReactNode;
  transparent?: boolean;
  /** Header surface; defaults to the grouped-page background. */
  background?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top, backgroundColor: transparent ? 'transparent' : background ?? c.background }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 6, gap: 4 }}>
        {!left ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 64, right: 64, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            {title ? (
              <Text style={[type.headline, { color: c.textPrimary }]} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            {subtitle ? (
              <Text style={[type.caption, { color: c.textSecondary }]} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        ) : null}
        {onBack ? <IconButton onPress={onBack} icon={<ChevronLeft size={26} color={c.textPrimary} />} label="Back" /> : <View style={{ width: 8 }} />}
        <View style={{ flex: 1, minWidth: 0 }}>{left ?? null}</View>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>{right}</View> : null}
      </View>
    </View>
  );
}

/** 40×40 round tap target for header icons. */
export function IconButton({
  icon,
  onPress,
  label,
  tint,
  style,
}: {
  icon: React.ReactNode;
  onPress?: () => void;
  label: string;
  /** Filled circle behind the icon (e.g. c.surface). */
  tint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <Press
      scale={0.86}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={6}
      style={[{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tint }, style]}
    >
      {icon}
    </Press>
  );
}

/* ─── Search & chips ──────────────────────────────────────────────────────── */

/**
 * 40px rounded search field. Pass `onPress` for a tappable placeholder that
 * opens a search screen, or TextInput props for a live field.
 */
export function SearchField({
  placeholder = 'Search',
  onPress,
  style,
  ...input
}: TextInputProps & { onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  const box: ViewStyle = {
    marginHorizontal: 16,
    marginBottom: 10,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: c.surface,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
  };
  const icon = <Search size={18} color={c.textSecondary} />;
  if (onPress) {
    return (
      <Press scale={0.98} onPress={onPress} style={[box, style]} accessibilityRole="search">
        {icon}
        <Text style={{ color: c.textSecondary, fontSize: 15.5 }}>{placeholder}</Text>
      </Press>
    );
  }
  return (
    <View style={[box, style]}>
      {icon}
      <TextInput
        placeholder={placeholder}
        placeholderTextColor={c.textSecondary}
        style={{ flex: 1, color: c.textPrimary, fontSize: 15.5, paddingVertical: 0 }}
        returnKeyType="search"
        {...input}
      />
    </View>
  );
}

export function Chip({ label, active, onPress, icon: Icon }: { label: string; active?: boolean; onPress?: () => void; icon?: LucideIcon | null }) {
  const c = useColors();
  return (
    <Press
      scale={0.93}
      feel={active ? undefined : 'select'}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      // 34pt visual height; hitSlop brings the tap target to 44pt (WCAG 2.5.8 / Apple HIG).
      hitSlop={{ top: 5, bottom: 5 }}
      style={{
        height: 34,
        paddingHorizontal: 14,
        borderRadius: 17,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        backgroundColor: active ? c.textPrimary : c.surface2, // surface matches grey screen backgrounds
      }}
    >
      {Icon ? <Icon size={16} strokeWidth={2.2} color={active ? c.white : c.textPrimary} /> : null}
      <Text style={{ fontSize: 14, fontWeight: '600', color: active ? c.white : c.textPrimary }}>{label}</Text>
    </Press>
  );
}

export function ChipRow({
  items,
  active,
  onChange,
}: {
  items: { key: string; label: string }[];
  active: string;
  onChange: (key: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'nowrap', gap: 8, paddingHorizontal: 16, paddingTop: 6, paddingBottom: 8 }}>
      {items.map(i => (
        <Chip key={i.key} label={i.label} active={i.key === active} onPress={() => onChange(i.key)} />
      ))}
    </View>
  );
}

/* ─── Grouped rows (settings / info screens) ──────────────────────────────── */

export function SectionLabel({ children }: { children: string }) {
  const c = useColors();
  return <Text style={[type.sectionLabel, { color: c.textSecondary, marginHorizontal: 30, marginTop: 18, marginBottom: 6 }]}>{children}</Text>;
}

/** Rounded card that groups Rows (prototype: 22px radius, b0 on bg). */
export function Group({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const c = useColors();
  return <View style={[{ marginHorizontal: 14, borderRadius: radius.card, backgroundColor: c.cardBg, overflow: 'hidden' }, style]}>{children}</View>;
}

export function Row({
  icon,
  iconBg,
  title,
  subtitle,
  value,
  onPress,
  chevron = !!onPress,
  toggle,
  destructive,
  right,
  first,
}: {
  icon?: React.ReactNode;
  /** Colored rounded square behind the icon. */
  iconBg?: string;
  title: string;
  subtitle?: string;
  value?: string;
  onPress?: () => void;
  chevron?: boolean;
  toggle?: { value: boolean; onChange: (v: boolean) => void; disabled?: boolean };
  destructive?: boolean;
  right?: React.ReactNode;
  /** Hide the top hairline (first row in a Group). */
  first?: boolean;
}) {
  const c = useColors();
  const { p, handlers } = usePressValue();
  const lit = useAnimatedStyle(() => ({ opacity: Math.max(0, p.value) }));
  const grown = useAnimatedStyle(() => ({ transform: [{ scale: 1 + 0.12 * p.value }] }));
  const nudged = useAnimatedStyle(() => ({ transform: [{ translateX: 4 * p.value }] }));
  return (
    <Pressable
      {...handlers}
      // A finger passing over while scrolling does not light the row.
      unstable_pressDelay={50}
      onPress={toggle ? () => { if (!toggle.disabled) { haptic('select'); toggle.onChange(!toggle.value); } } : onPress}
      disabled={toggle ? !!toggle.disabled : !onPress}
      accessibilityRole={toggle ? 'switch' : onPress ? 'button' : undefined}
      accessibilityLabel={toggle ? (subtitle ? `${title}, ${subtitle}` : title) : undefined}
      accessibilityState={toggle ? { checked: toggle.value, disabled: !!toggle.disabled } : undefined}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, minHeight: 52 }}
    >
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: c.surface2 }, lit]} />
      {!first ? <View style={{ position: 'absolute', top: 0, left: icon ? 58 : 14, right: 0, height: 0.5, backgroundColor: c.hairline }} /> : null}
      {icon ? (
        <Animated.View style={grown}>
          {iconBg ? <IconTile color={iconBg}>{icon}</IconTile> : <View style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>{icon}</View>}
        </Animated.View>
      ) : null}
      <View style={{ flex: 1, paddingVertical: 10 }}>
        <Text style={{ fontSize: 15.5, fontWeight: '500', color: destructive ? c.error : c.textPrimary }}>{title}</Text>
        {subtitle ? <Text style={{ fontSize: 13, color: c.textSecondary, marginTop: 1 }}>{subtitle}</Text> : null}
      </View>
      {value ? <Text style={{ color: c.textSecondary, fontSize: 14.5 }}>{value}</Text> : null}
      {right ? <View style={{ alignSelf: 'center', alignItems: 'flex-end' }}>{right}</View> : null}
      {toggle ? (
        <View style={{ justifyContent: 'center', alignItems: 'center', alignSelf: 'center' }}>
          <Switch accessible={false} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden value={toggle.value} onValueChange={toggle.onChange} disabled={toggle.disabled} trackColor={{ true: c.success, false: c.switchOff }} />
        </View>
      ) : chevron ? (
        <Animated.View style={nudged}><ChevronRight size={18} color={c.textTertiary} /></Animated.View>
      ) : null}
    </Pressable>
  );
}

/* ─── Buttons ─────────────────────────────────────────────────────────────── */

export function Button({
  title,
  onPress,
  variant = 'primary',
  size = 'lg',
  icon,
  loading,
  disabled,
  style,
}: {
  title: string;
  onPress?: () => void;
  /** primary = the one pink action per screen. */
  variant?: 'primary' | 'secondary' | 'plain' | 'danger' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  loading?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const c = useColors();
  const { isDark } = useAppTheme();
  const h = size === 'lg' ? 50 : size === 'md' ? 42 : 34;
  const bg = { primary: c.primaryStrong, secondary: c.surface, plain: 'transparent', danger: c.error, dark: c.textPrimary }[variant];
  const fg = { primary: '#FFFFFF', secondary: c.textPrimary, plain: isDark ? c.primary : c.primaryStrong /* #FF4E8C is ~3:1 on light grey */, danger: '#FFFFFF', dark: c.white }[variant];
  return (
    <Press
      onPress={onPress}
      disabled={disabled || loading}
      accessibilityRole="button"
      style={[
        {
          height: h,
          borderRadius: h / 2,
          paddingHorizontal: size === 'sm' ? 14 : 20,
          backgroundColor: bg,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          opacity: disabled ? 0.45 : 1,
        },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={fg} /> : icon}
      {/* Large text or a long name shrinks to fit instead of being cut off. */}
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        style={{ flexShrink: 1, textAlign: 'center', color: fg, fontWeight: '700', fontSize: size === 'sm' ? 14 : 16 }}
      >
        {title}
      </Text>
    </Press>
  );
}

/* ─── Avatars & badges ────────────────────────────────────────────────────── */

const INITIAL_COLORS = ['#FF4E8C', '#0A84FF', '#FF9F0A', '#1FB37A', '#8E5CF7', '#FF6B3D'];

export function Avatar({
  uri,
  source,
  name,
  size = 54,
  online,
  ring,
  color,
  square,
}: {
  uri?: string | null;
  source?: ImageSourcePropType;
  name?: string;
  size?: number;
  online?: boolean;
  /** Pink story ring around the avatar. */
  ring?: boolean;
  color?: string;
  /** Rounded square, as in the chat list. */
  square?: boolean;
}) {
  const c = useColors();
  // 0: as given. 1: the same photo on the other CDN. 2: neither has it, so the initial.
  const [missed, setMissed] = useState({ uri, times: 0 });
  const times = missed.uri === uri ? missed.times : 0;
  const other = otherCdnUrl(uri);
  const shown = times === 0 ? uri : times === 1 ? other : null;
  const initial = (name ?? '?').trim().charAt(0).toUpperCase() || '?';
  const bg = color ?? INITIAL_COLORS[(name ?? '').length % INITIAL_COLORS.length];
  const img = source ?? (shown ? { uri: shown } : undefined);
  const round = square ? Math.round(size * 0.36) : size / 2;
  const imgStyle = { width: size, height: size, borderRadius: round, backgroundColor: c.surface };
  const inner = !source && shown && /^https?:/i.test(shown) ? (
    // Remote photos come from the disk cache at once, without a fade or flicker.
    <FastImage source={{ uri: shown }} style={imgStyle} onError={() => setMissed({ uri, times: times === 0 && other ? 1 : 2 })} />
  ) : img ? (
    <Image source={img} style={imgStyle} />
  ) : (
    <View style={{ width: size, height: size, borderRadius: round, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontWeight: '700', fontSize: size * 0.4 }}>{initial}</Text>
    </View>
  );
  const dot = Math.max(10, Math.round(size * 0.28));
  return (
    <View style={{ width: ring ? size + 8 : size, height: ring ? size + 8 : size, alignItems: 'center', justifyContent: 'center' }}>
      {ring ? <View style={{ position: 'absolute', width: size + 8, height: size + 8, borderRadius: (size + 8) / 2, borderWidth: 2.5, borderColor: c.primary }} /> : null}
      {inner}
      {online ? (
        <View
          style={{
            position: 'absolute',
            right: square ? -3 : ring ? 4 : 1,
            bottom: square ? -3 : ring ? 4 : 1,
            width: dot,
            height: dot,
            borderRadius: dot / 2,
            backgroundColor: ONLINE,
            borderWidth: 2.5,
            borderColor: c.white,
          }}
        />
      ) : null}
    </View>
  );
}

/** Unread count pill (pink, or grey when muted). */
export function CountBadge({ count, muted }: { count: number; muted?: boolean }) {
  const c = useColors();
  if (!count) return null;
  return (
    <Bump value={count} style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: muted ? c.textTertiary : c.primaryStrong, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: '#fff', fontSize: 12, fontWeight: '700' }}>{count > 99 ? '99+' : count}</Text>
    </Bump>
  );
}

/** Small status pill: ok (green), warn (amber), info (pink tint), neutral. */
export function Pill({ label, tone = 'neutral' }: { label: string; tone?: 'ok' | 'warn' | 'info' | 'neutral' | 'danger' }) {
  const c = useColors();
  const map = {
    ok: ['rgba(31,179,122,0.14)', c.success],
    warn: ['rgba(255,159,10,0.16)', c.warning],
    info: [c.primaryTint, c.primary],
    danger: ['rgba(255,59,78,0.14)', c.error],
    neutral: [c.surface2, c.textSecondary],
  }[tone];
  return (
    <View style={{ alignSelf: 'flex-start', paddingHorizontal: 8, height: 22, borderRadius: 11, backgroundColor: map[0], justifyContent: 'center' }}>
      <Text style={{ color: map[1], fontSize: 12, fontWeight: '700' }}>{label}</Text>
    </View>
  );
}

/** Plain rounded surface card. */
export function Card({ children, style, onPress }: { children: React.ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void }) {
  const c = useColors();
  const s: StyleProp<ViewStyle> = [{ borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14 }, style];
  return onPress ? (
    <Press scale={0.98} onPress={onPress} style={s}>
      {children}
    </Press>
  ) : (
    <View style={s}>{children}</View>
  );
}

/** Centered empty / info state. */
export function EmptyState({ icon, title, body, action, good }: { icon?: React.ReactNode; title: string; body?: string; action?: React.ReactNode; /** Green circle, for a finished step. */ good?: boolean }) {
  const c = useColors();
  return (
    <View style={{ alignItems: 'center', paddingHorizontal: 32, paddingVertical: 48, gap: 8 }}>
      {icon ? <Pop style={{ width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center', marginBottom: 10, backgroundColor: good ? c.success + '26' : c.cardBg }}>{icon}</Pop> : null}
      <Text style={[type.headline, { color: c.textPrimary, textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[type.sub, { color: c.textSecondary, textAlign: 'center' }]}>{body}</Text> : null}
      {action ? <View style={{ marginTop: 14, alignSelf: 'stretch' }}>{action}</View> : null}
    </View>
  );
}

/** A failed load. Never use EmptyState for this: "no data" and "could not load" must read differently. */
export function ErrorState({ title, body, onRetry }: { title?: string; body?: string; onRetry: () => void }) {
  const t = useT();
  return <EmptyState title={title ?? t.load_failed_title} body={body ?? t.load_failed_body} action={<Button title={t.try_again} variant="secondary" onPress={onRetry} />} />;
}
