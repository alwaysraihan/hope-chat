import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import SheetModal, { SheetFlatList } from '../ui/SheetModal';
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import {
  Clock,
  Plus,
  Trash2,
  CalendarClock,
  Settings,
  ChevronDown,
  X,
} from 'lucide-react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

import { themedStyles, colorss } from '../theme';
import { useColors } from '../context/ThemeContext';
import { Group, NavHeader, Row, Button, SectionLabel, radius } from '../ui';
import { tile } from '../components/booking/creator';
import type { RootStackNavigatorParamList } from '../types/navigators';
import { useAppSelector } from '../hooks/redux';
import { selectAuthToken, selectHopenityProfile } from '../redux/features/auth/authSlice';
import {
  fetchMyPremiumProfile,
  savePremiumProfile,
  type PremiumCallProfile,
  type DaySlot,
  type WeeklySchedule,
} from '../services/premiumCallService';
import { openHopenityBestEffort } from '../services/hopenityLinking';
import { getDeviceTimezone, formatTimezoneLabel } from '../utils/timezone';
import {
  currencyForCountry,
  symbolForCurrency,
  convertFromUSD,
  convertToUSD,
  rateFromUSD,
} from '../utils/currency';

import { useT } from '../hooks/useT';
import { Dialog } from '../components/AppDialog';
type Props = NativeStackScreenProps<RootStackNavigatorParamList, 'PremiumCallSetup'>;
type Tab = 'availability' | 'pricing' | 'about';
type Day = 'monday' | 'tuesday' | 'wednesday' | 'thursday' | 'friday' | 'saturday' | 'sunday';

const DAYS: Day[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];

// Default for the first slot when a day is first enabled — 1 hour is a
// reasonable starting point; the creator adjusts from there.
const DEFAULT_SLOT: DaySlot = { start: '10:00', end: '11:00' };

function toHHMM(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Build a new slot starting right after the latest end time of existing slots. */
function nextSlotAfter(existing: DaySlot[]): DaySlot | null {
  if (!existing.length) return { ...DEFAULT_SLOT };

  const maxEndMin = existing.reduce((max, slot) => {
    const [h, m] = slot.end.split(':').map(Number);
    return Math.max(max, h * 60 + m);
  }, 0);

  // No room after 23:00
  if (maxEndMin >= 23 * 60) return null;

  const newStart = maxEndMin;
  const newEnd   = Math.min(newStart + 60, 24 * 60); // +1 hour, cap at midnight
  return { start: toHHMM(newStart), end: toHHMM(newEnd) };
}

const HOURS   = Array.from({ length: 24 }, (_, i) => i);           // 0–23
const MINUTES = [0, 15, 30, 45];

function padZ(n: number): string {
  return String(n).padStart(2, '0');
}

function formatTime(hhmm: string): string {
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr ?? '0', 10);
  const m = parseInt(mStr ?? '0', 10);
  const period = h < 12 ? 'AM' : 'PM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${padZ(m)} ${period}`;
}

// ─── Time Picker ─────────────────────────────────────────────────────────────

const ITEM_H = 44;
const VISIBLE = 5;
const PICKER_H = ITEM_H * VISIBLE;

function ColumnPicker<T extends number>({
  items,
  selected,
  onSelect,
  label,
}: {
  items: T[];
  selected: T;
  onSelect: (v: T) => void;
  label: (v: T) => string;
}) {
  const listRef = useRef<FlatList<T>>(null);
  const selectedIdx = items.indexOf(selected);

  useEffect(() => {
    if (listRef.current && selectedIdx >= 0) {
      listRef.current.scrollToIndex({
        index: selectedIdx,
        animated: false,
        viewPosition: 0.5,
      });
    }
  }, []);

  return (
    <View style={tp.col}>
      <SheetFlatList
        alone
        ref={listRef}
        data={items}
        keyExtractor={v => String(v)}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        getItemLayout={(_, idx) => ({ length: ITEM_H, offset: ITEM_H * idx, index: idx })}
        contentContainerStyle={{ paddingVertical: ITEM_H * 2 }}
        style={{ height: PICKER_H }}
        renderItem={({ item }) => {
          const active = item === selected;
          return (
            <TouchableOpacity
              style={[tp.item, active && tp.itemActive]}
              onPress={() => onSelect(item)}
              activeOpacity={0.7}
            >
              <Text style={[tp.itemText, active && tp.itemTextActive]}>
                {label(item)}
              </Text>
            </TouchableOpacity>
          );
        }}
      />
      {/* Selection indicator lines */}
      <View pointerEvents="none" style={tp.overlay}>
        <View style={tp.selectionLine} />
        <View style={[tp.selectionLine, { marginTop: ITEM_H - 1 }]} />
      </View>
    </View>
  );
}

const tp = themedStyles(() => StyleSheet.create({
  col: { flex: 1, overflow: 'hidden' },
  item: {
    height: ITEM_H,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 8,
  },
  itemActive: { backgroundColor: `${colorss.primary}15` },
  itemText: { fontSize: 18, color: colorss.textSecondary, fontWeight: '400' },
  itemTextActive: { color: colorss.primary, fontWeight: '700', fontSize: 20 },
  overlay: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    justifyContent: 'center',
    pointerEvents: 'none',
  },
  selectionLine: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colorss.border,
    marginHorizontal: 8,
  },
}));

function TimePickerModal({
  visible,
  initialValue,
  onConfirm,
  onClose,
}: {
  visible: boolean;
  initialValue: string;
  onConfirm: (hhmm: string) => void;
  onClose: () => void;
}) {
  const t = useT().pcs;
  const [hStr, mStr] = initialValue.split(':');
  const [hour, setHour] = useState<number>(parseInt(hStr ?? '9', 10));
  const [minute, setMinute] = useState<number>(
    MINUTES.includes(parseInt(mStr ?? '0', 10))
      ? parseInt(mStr ?? '0', 10)
      : 0,
  );

  // Reset when modal opens with a new value
  useEffect(() => {
    if (visible) {
      const [h, m] = initialValue.split(':');
      setHour(parseInt(h ?? '9', 10));
      setMinute(MINUTES.includes(parseInt(m ?? '0', 10)) ? parseInt(m ?? '0', 10) : 0);
    }
  }, [visible, initialValue]);

  return (
    <SheetModal visible={visible} onClose={onClose}>
      <View style={tpm.sheet}>
        <View style={tpm.handle} />
        <Text style={tpm.title}>
          {t.selectTime} · {formatTime(`${padZ(hour)}:${padZ(minute)}`)}
        </Text>

        <View style={tpm.columnsWrap}>
          {/* Hour column */}
          <ColumnPicker
            items={HOURS}
            selected={hour}
            onSelect={setHour}
            label={h => {
              const period = h < 12 ? 'AM' : 'PM';
              const h12 = h % 12 === 0 ? 12 : h % 12;
              return `${h12} ${period}`;
            }}
          />

          <Text style={tpm.colon}>:</Text>

          {/* Minute column */}
          <ColumnPicker
            items={MINUTES}
            selected={minute}
            onSelect={setMinute}
            label={m => padZ(m)}
          />
        </View>

        <View style={tpm.actions}>
          <TouchableOpacity style={tpm.cancelBtn} onPress={onClose}>
            <Text style={tpm.cancelText}>{t.cancel}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={tpm.confirmBtn}
            onPress={() => {
              onConfirm(`${padZ(hour)}:${padZ(minute)}`);
              onClose();
            }}
          >
            <Text style={tpm.confirmText}>{t.setTime}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </SheetModal>
  );
}

const tpm = themedStyles(() => StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: {
    backgroundColor: colorss.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: Platform.OS === 'ios' ? 32 : 20,
  },
  handle: {
    width: 36, height: 4, borderRadius: 2,
    backgroundColor: colorss.border,
    alignSelf: 'center', marginTop: 12, marginBottom: 4,
  },
  title: {
    fontSize: 16, fontWeight: '700', color: colorss.textPrimary,
    textAlign: 'center', paddingVertical: 12,
  },
  columnsWrap: {
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 32, gap: 8,
  },
  colon: { fontSize: 24, fontWeight: '700', color: colorss.textPrimary, marginBottom: 4 },
  actions: {
    flexDirection: 'row', gap: 12,
    paddingHorizontal: 20, paddingTop: 16,
  },
  cancelBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12,
    backgroundColor: colorss.backgroundDeep, alignItems: 'center',
  },
  cancelText: { fontSize: 15, fontWeight: '600', color: colorss.textSecondary },
  confirmBtn: {
    flex: 1, paddingVertical: 13, borderRadius: 12,
    backgroundColor: colorss.primary, alignItems: 'center',
  },
  confirmText: { fontSize: 15, fontWeight: '700', color: '#fff' },
}));

// ─── SlotRow with tap-to-pick times ──────────────────────────────────────────

function SlotRow({
  slot,
  onUpdate,
  onRemove,
}: {
  slot: DaySlot;
  onUpdate: (s: DaySlot) => void;
  onRemove: () => void;
}) {
  const c = useColors();
  const t = useT().pcs;
  const [pickerTarget, setPickerTarget] = useState<'start' | 'end' | null>(null);
  const pill = {
    flex: 1, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 5,
    borderRadius: radius.sm, minHeight: 44, backgroundColor: c.primaryTint,
  };
  return (
    <>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingBottom: 10 }}>
        <TouchableOpacity style={pill} accessibilityRole="button" accessibilityLabel={`${t.startTime}: ${formatTime(slot.start)}`} onPress={() => setPickerTarget('start')} activeOpacity={0.7}>
          <Clock size={13} color={c.primary} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: c.primary }}>{formatTime(slot.start)}</Text>
        </TouchableOpacity>
        <Text style={{ color: c.textSecondary, fontSize: 16 }}>→</Text>
        <TouchableOpacity style={pill} accessibilityRole="button" accessibilityLabel={`${t.endTime}: ${formatTime(slot.end)}`} onPress={() => setPickerTarget('end')} activeOpacity={0.7}>
          <Clock size={13} color={c.primary} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: c.primary }}>{formatTime(slot.end)}</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={onRemove} accessibilityRole="button" accessibilityLabel={t.removeTime} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
          <Trash2 size={16} color={c.error} />
        </TouchableOpacity>
      </View>

      <TimePickerModal
        visible={pickerTarget === 'start'}
        initialValue={slot.start}
        onConfirm={v => onUpdate({ ...slot, start: v })}
        onClose={() => setPickerTarget(null)}
      />
      <TimePickerModal
        visible={pickerTarget === 'end'}
        initialValue={slot.end}
        onConfirm={v => onUpdate({ ...slot, end: v })}
        onClose={() => setPickerTarget(null)}
      />
    </>
  );
}

// ─── PriceTile: one length, one price ────────────────────────────────────────

export function PriceTile({
  label,
  /** Value in LOCAL currency units (already converted for display). */
  value,
  symbol,
  onChange,
  full,
}: {
  label: string;
  value: number | null;
  symbol: string;
  onChange: (v: number | null) => void;
  /** Take the whole row instead of half of it. */
  full?: boolean;
}) {
  const c = useColors();
  const t = useT().pcs;
  const ref = useRef<React.ComponentRef<typeof TextInput>>(null);
  const [editing, setEditing] = useState(false);
  const active = editing || value != null;

  // The whole tile opens the price box. A box that kept focus with the keyboard
  // closed will not reopen it, so let go first.
  const open = () => {
    if (!active) { setEditing(true); return; }
    if (ref.current?.isFocused()) ref.current.blur();
    ref.current?.focus();
  };

  return (
    <Pressable
      onPress={open}
      accessible={!active}
      accessibilityRole="button"
      accessibilityLabel={`${t.setPrice}: ${label}`}
      style={{ flexBasis: full ? '100%' : '46%', flexGrow: 1, minHeight: 92, borderRadius: 16, backgroundColor: c.surface, padding: 10, justifyContent: 'space-between', borderWidth: 1.5, borderColor: editing ? c.primary : 'transparent' }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 28 }}>
        <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: c.textSecondary }}>{label}</Text>
        {value != null ? (
          <Pressable
            onPress={() => { ref.current?.blur(); setEditing(false); onChange(null); }}
            accessibilityRole="button"
            accessibilityLabel={`${t.clearPrice}: ${label}`}
            hitSlop={10}
            style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: c.cardBg }}
          >
            <X size={15} color={c.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      {active ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40 }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: c.textSecondary }}>{symbol}</Text>
          <TextInput
            ref={ref}
            autoFocus={editing && value == null}
            value={value != null ? String(Math.round(value)) : ''}
            onChangeText={text => {
              const n = parseFloat(text.replace(/,/g, ''));
              onChange(Number.isFinite(n) && n >= 0 ? n : null);
            }}
            onFocus={() => setEditing(true)}
            onBlur={() => setEditing(false)}
            accessibilityLabel={`${t.price}: ${label}`}
            style={{ flex: 1, minWidth: 0, padding: 0, fontSize: 22, fontWeight: '800', color: c.textPrimary }}
            keyboardType="numeric"
            returnKeyType="done"
          />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, minHeight: 40, borderRadius: 20, backgroundColor: c.primaryTint }}>
          <Plus size={16} color={c.primary} />
          <Text style={{ fontSize: 14, fontWeight: '700', color: c.primary }}>{t.setPrice}</Text>
        </View>
      )}
    </Pressable>
  );
}

// ─── Main screen ──────────────────────────────────────────────────────────────

export default function PremiumCallSetupScreen({ navigation }: Props) {
  const c = useColors();
  const t = useT().pcs;
  const [openDay, setOpenDay] = useState<Day | null>(null);
  const token   = useAppSelector(selectAuthToken);
  const profile = useAppSelector(selectHopenityProfile);

  // Creator's currency — derived from their Hopenity country profile.
  const currency = currencyForCountry(profile?.country);
  const symbol   = symbolForCurrency(currency);
  const rate     = rateFromUSD(currency);

  // Convert a USD value (from DB) to local currency for display/input.
  const toLocal = (usd: number | null): number | null =>
    usd != null ? usd * rate : null;
  // Convert a local-currency input back to USD before saving.
  const toUSD = (local: number | null): number | null =>
    local != null ? convertToUSD(local, currency) : null;

  const [activeTab, setActiveTab] = useState<Tab>('availability');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saveFailed, setSaveFailed] = useState(false);

  const [isEnabled, setIsEnabled] = useState(false);
  const [anytime, setAnytime] = useState(false);
  const [schedule, setSchedule] = useState<WeeklySchedule>({});
  // Price state is stored in LOCAL currency for the input fields.
  const [price5, setPrice5]   = useState<number | null>(null);
  const [price10, setPrice10] = useState<number | null>(null);
  const [price30, setPrice30] = useState<number | null>(null);
  const [price60, setPrice60] = useState<number | null>(null);
  const [wishPrice, setWishPrice] = useState<number | null>(null);
  const [expertise, setExpertise] = useState<string[]>([]);
  const [expertiseInput, setExpertiseInput] = useState('');
  const [bio, setBio] = useState('');

  const [serviceDown, setServiceDown] = useState(false);

  useEffect(() => {
    if (!token) { setLoading(false); return; }
    fetchMyPremiumProfile(token)
      .then(({ profile: p, serverError }) => {
        if (serverError) {
          setServiceDown(true);
          return;
        }
        if (p) {
          setIsEnabled(p.isEnabled);
          setAnytime(p.anytime);
          setSchedule(p.weeklySchedule ?? {});
          // Convert USD prices from DB → local currency for input display
          setPrice5(toLocal(p.price5min));
          setPrice10(toLocal(p.price10min));
          setPrice30(toLocal(p.price30min));
          setPrice60(toLocal(p.price60min));
          setWishPrice(toLocal(p.hopeWishPrice));
          setExpertise(p.expertise ?? []);
          setBio(p.bio ?? '');
        }
      })
      .catch(() => setServiceDown(true))
      .finally(() => setLoading(false));
  // toLocal captures rate at mount; re-run if profile country changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const toggleDay = useCallback((day: Day) => {
    setSchedule(prev => {
      if (prev[day]?.length) {
        const next = { ...prev };
        delete next[day];
        return next;
      }
      return { ...prev, [day]: [{ ...DEFAULT_SLOT }] };
    });
  }, []);

  const addSlot = useCallback((day: Day) => {
    setSchedule(prev => {
      const existing = prev[day] ?? [];
      const next = nextSlotAfter(existing);
      if (!next) return prev; // no room after 23:00 — silently block
      return { ...prev, [day]: [...existing, next] };
    });
  }, []);

  const updateSlot = useCallback((day: Day, idx: number, slot: DaySlot) => {
    setSchedule(prev => {
      const slots = [...(prev[day] ?? [])];
      slots[idx] = slot;
      return { ...prev, [day]: slots };
    });
  }, []);

  const removeSlot = useCallback((day: Day, idx: number) => {
    setSchedule(prev => {
      const slots = (prev[day] ?? []).filter((_, i) => i !== idx);
      if (!slots.length) {
        const next = { ...prev };
        delete next[day];
        return next;
      }
      return { ...prev, [day]: slots };
    });
  }, []);

  const addExpertise = () => {
    const tag = expertiseInput.trim();
    if (tag && !expertise.includes(tag)) setExpertise(prev => [...prev, tag]);
    setExpertiseInput('');
  };

  const handleSave = async () => {
    if (!token) return;
    setSaving(true);
    setSaveFailed(false);
    // Convert local-currency inputs back to USD before persisting to DB.
    // timezone is deliberately excluded — the premium-calls backend does not
    // have this column yet. Re-add once the server migration is deployed.
    const { ok, message, status } = await savePremiumProfile({
      isEnabled, anytime, weeklySchedule: schedule,
      price5min:    toUSD(price5),
      price10min:   toUSD(price10),
      price30min:   toUSD(price30),
      price60min:   toUSD(price60),
      hopeWishPrice:toUSD(wishPrice),
      expertise, bio,
    }, token);
    setSaving(false);

    if (ok) {
      Dialog.alert(t.saved, t.savedBody);
      navigation.goBack();
      return;
    }

    setSaveFailed(true);

    // 500 = backend service is down or DB migration is pending — not a user error.
    if (status === 500 || status === 0) {
      Dialog.alert(
        t.serverTitle,
        t.serverBody,
        [{ text: t.ok }],
      );
      return;
    }

    // 403 = verification gate.
    const isVerificationError =
      status === 403 ||
      (typeof message === 'string' && message.toLowerCase().includes('verif'));

    if (isVerificationError) {
      Dialog.alert(
        t.verifyTitle,
        message ?? t.verifyBody,
        [
          { text: t.getVerified, onPress: () => void openHopenityBestEffort().catch(() => undefined) },
          { text: t.ok, style: 'cancel' },
        ],
      );
    } else {
      Dialog.alert(t.failTitle, message ?? t.failBody);
    }
  };

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: c.background }}>
        <ActivityIndicator size="large" color={c.primary} />
      </View>
    );
  }

  const card = { marginHorizontal: 14, marginBottom: 12, borderRadius: radius.card, backgroundColor: c.cardBg, padding: 14 } as const;
  const h2 = { fontSize: 16, fontWeight: '700' as const, color: c.textPrimary };
  const sub = { fontSize: 13, color: c.textSecondary, marginTop: 2 };
  // Rows bring their own side padding, so pull them out to the card's edges.
  const bleed = { marginHorizontal: -14 };
  const dayName = { fontSize: 14.5, fontWeight: '700' as const, color: c.textPrimary };
  const link = { fontSize: 13.5, fontWeight: '700' as const, color: c.primary };
  const input = { borderRadius: radius.md, backgroundColor: c.surface, paddingHorizontal: 12, color: c.textPrimary, fontSize: 14 };

  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader
        title={t.title}
        onBack={() => navigation.goBack()}
        right={
          <Button
            title={t.save}
            variant="plain"
            size="sm"
            loading={saving}
            disabled={saving || serviceDown}
            onPress={handleSave}
          />
        }
      />

      {serviceDown || saving || saveFailed ? (
        <View accessibilityLiveRegion="polite" style={{ backgroundColor: saving ? c.primaryTint : 'rgba(255,159,10,0.16)', paddingHorizontal: 14, paddingVertical: 10 }}>
          <Text style={{ fontSize: 13, color: saving ? c.textPrimary : c.warning, lineHeight: 18 }}>
            {serviceDown ? t.down : saving ? t.saving : t.notSaved}
          </Text>
        </View>
      ) : null}

      <KeyboardAwareScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingTop: 12 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        bottomOffset={24}
        extraKeyboardSpace={16}
      >
        {/* Paid video calls: toggle + price per length */}
        <View style={card}>
          <View style={bleed}>
            <Row
              first
              title={t.paidTitle}
              subtitle={t.paidSub}
              toggle={{ value: isEnabled, onChange: setIsEnabled }}
            />
          </View>
          {isEnabled ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              <PriceTile label={t.min5} symbol={symbol} value={price5} onChange={setPrice5} />
              <PriceTile label={t.min10} symbol={symbol} value={price10} onChange={setPrice10} />
              <PriceTile label={t.min30} symbol={symbol} value={price30} onChange={setPrice30} />
              <PriceTile label={t.hour1} symbol={symbol} value={price60} onChange={setPrice60} />
            </View>
          ) : (
            <Text style={[sub, { marginTop: 4 }]}>
              {[price5, price10, price30, price60].some(p => p != null) ? t.paidKept : t.paidOff}
            </Text>
          )}
        </View>

        {/* Your week */}
        <View style={card}>
          <Text style={h2}>{t.week}</Text>
          <Text style={sub}>{t.weekSub.replace('{zone}', formatTimezoneLabel(getDeviceTimezone()))}</Text>
          <View style={bleed}>
            <Row
              first
              title={t.anytime}
              subtitle={t.anytimeSub}
              toggle={{ value: anytime, onChange: setAnytime }}
            />
          </View>
          {!anytime && DAYS.map(key => {
            const slots = schedule[key] ?? [];
            const open = openDay === key && slots.length > 0;
            const label = t[key];
            return (
              <View key={key} style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.hairline, paddingVertical: 8 }}>
                {slots.length === 0 ? (
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <Text style={dayName}>{label}</Text>
                    <Pressable
                      onPress={() => { toggleDay(key); setOpenDay(key); }}
                      accessibilityRole="button"
                      accessibilityLabel={`${t.addHours}: ${label}`}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40, paddingHorizontal: 14, borderRadius: 20, backgroundColor: c.primaryTint }}
                    >
                      <Plus size={15} color={c.primary} />
                      <Text style={link}>{t.addHours}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Pressable
                    onPress={() => setOpenDay(open ? null : key)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: open }}
                    accessibilityLabel={`${t.editHours}: ${label}, ${slots.map(sl => `${formatTime(sl.start)} – ${formatTime(sl.end)}`).join(', ')}`}
                    style={{ minHeight: 44, justifyContent: 'center', gap: 6 }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Text style={[dayName, { flex: 1 }]}>{label}</Text>
                      <ChevronDown size={18} color={c.textTertiary} style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }} />
                    </View>
                    {!open ? (
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                        {slots.map((sl, i) => (
                          <View key={i} style={{ paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, backgroundColor: c.surface }}>
                            <Text style={{ fontSize: 12.5, fontWeight: '600', color: c.textPrimary }}>{`${formatTime(sl.start)} – ${formatTime(sl.end)}`}</Text>
                          </View>
                        ))}
                      </View>
                    ) : null}
                  </Pressable>
                )}

                {open && (
                  <View style={{ marginTop: 6, marginHorizontal: -14 }}>
                    {slots.map((slot, idx) => (
                      <SlotRow
                        key={idx}
                        slot={slot}
                        onUpdate={s2 => updateSlot(key, idx, s2)}
                        onRemove={() => removeSlot(key, idx)}
                      />
                    ))}
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: 14, gap: 8 }}>
                      <Pressable onPress={() => addSlot(key)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}>
                        <Plus size={14} color={c.primary} />
                        <Text style={link}>{t.addTime}</Text>
                      </Pressable>
                      <Pressable onPress={() => { toggleDay(key); setOpenDay(null); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                        <Text style={[link, { color: c.error }]}>{t.dayOff}</Text>
                      </Pressable>
                    </View>
                  </View>
                )}
              </View>
            );
          })}
        </View>

        {/* Hope Wish */}
        <View style={card}>
          <Text style={h2}>{t.wishTitle}</Text>
          <Text style={[sub, { marginBottom: 10 }]}>{t.wishSub}</Text>
          <View style={{ flexDirection: 'row' }}>
            <PriceTile full label={t.wishPer} symbol={symbol} value={wishPrice} onChange={setWishPrice} />
          </View>
        </View>

        {/* About */}
        <View style={card}>
          <Text style={h2}>{t.expertise}</Text>
          <Text style={[sub, { marginBottom: 10 }]}>{t.expertiseSub}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
            {expertise.map(tag => (
              <TouchableOpacity
                key={tag}
                style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: c.primaryTint, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 }}
                onPress={() => setExpertise(prev => prev.filter(x => x !== tag))}
              >
                <Text style={{ fontSize: 13, color: c.primary, fontWeight: '600' }}>{tag}</Text>
                <Text style={{ fontSize: 12, color: c.primary }}> ✕</Text>
              </TouchableOpacity>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput
              value={expertiseInput}
              onChangeText={setExpertiseInput}
              style={[input, { flex: 1, height: 44 }]}
              placeholder={t.expertiseHint}
              placeholderTextColor={c.textTertiary}
              onSubmitEditing={addExpertise}
              returnKeyType="done"
            />
            <TouchableOpacity style={{ width: 44, height: 44, borderRadius: radius.md, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }} onPress={addExpertise} accessibilityRole="button" accessibilityLabel={t.addTag}>
              <Plus size={18} color="#fff" />
            </TouchableOpacity>
          </View>

          <Text style={[h2, { marginTop: 18 }]}>{t.about}</Text>
          <Text style={[sub, { marginBottom: 10 }]}>{t.aboutSub}</Text>
          <TextInput
            value={bio}
            onChangeText={setBio}
            style={[input, { minHeight: 110, padding: 12 }]}
            multiline
            maxLength={300}
            placeholder={t.aboutHint}
            placeholderTextColor={c.textTertiary}
            textAlignVertical="top"
          />
          <Text style={{ fontSize: 12, color: c.textTertiary, textAlign: 'right', marginTop: 4 }}>{bio.length}/300</Text>
        </View>

        <Group>
          <Row first {...tile(Settings, '#8E8E99')} title={t.rules} subtitle={t.rulesSub} onPress={() => navigation.navigate('BookingRules')} />
          <Row {...tile(CalendarClock, c.success)} title={t.bookings} subtitle={t.bookingsSub} onPress={() => navigation.navigate('CreatorDashboard')} />
        </Group>

        <View style={{ height: 48 }} />
      </KeyboardAwareScrollView>
    </View>
  );
}
