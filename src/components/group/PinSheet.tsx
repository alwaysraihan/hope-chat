import PlaceText from '../location/PlaceText';
import { visibleText } from '../../services/visibleText';
import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Pin as PinIcon, Users } from 'lucide-react-native';
import { useColors } from '../../hooks/useColors';
import { Group, Row, SectionLabel, type } from '../../ui';
import { Toast } from '../Toast';
import { Segments } from '../privacy/parts';
import { RadioMark } from './Choice';
import { GroupSheet, SheetButtons, SheetTitle } from './GroupSheet';
import { PIN_DURATIONS, getPins, pinFailureCopy, pinMessage, type PinDuration, type PinScope } from '../../services/v2/pinnedMessages';

export type PinTarget = { messageId: string; text: string; senderName: string };
type Props = {
  visible: boolean;
  chatId: string;
  /** DM lets the person choose "just me"; a group is always for everyone. */
  isGroup: boolean;
  /** false = pinning limited to admins and the viewer is not one (grppindenied). */
  canPin?: boolean;
  /** Names the admins to ask, e.g. "Ask Rafi or Sadia". */
  adminNames?: string[];
  peerName?: string;
  /** v1 1:1 chat (`?scope=v1`). */
  v1?: boolean;
  peerUserId?: string;
  message: PinTarget | null;
  onClose: () => void;
  /** Called after a successful pin so the thread refreshes its banner. */
  onPinned?: () => void;
  onManage?: () => void;
};

/** grppin, grppingroup, grppindenied, grppinlimit in one sheet. */
export function PinSheet({ visible, chatId, isGroup, canPin = true, adminNames = [], peerName, v1, peerUserId, message, onClose, onPinned, onManage }: Props) {
  const c = useColors();
  const [scope, setScope] = useState<PinScope>('EVERYONE');
  const [duration, setDuration] = useState<PinDuration>('7d');
  const [limit, setLimit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [oldest, setOldest] = useState<string | null>(null);
  // Name the pin that will be replaced, so the person knows what they lose.
  useEffect(() => {
    if (!limit) { setOldest(null); return; }
    let live = true;
    getPins(chatId, peerUserId, v1).then(ps => {
      if (!live || !ps.length) return;
      const o = [...ps].sort((a, b) => a.createdAt - b.createdAt)[0];
      if (o.text) setOldest(visibleText(o.text));
    }).catch(() => {});
    return () => { live = false; };
  }, [limit, chatId, peerUserId, v1]);
  if (!message) return null;
  const close = () => { setLimit(false); onClose(); };

  const submit = async (replaceOldest = false) => {
    setBusy(true);
    const r = await pinMessage(chatId, message, { scope: isGroup ? 'EVERYONE' : scope, duration, replaceOldest, canPin, v1 });
    setBusy(false);
    if (r.ok) {
      Toast.success(`Pinned ${scope === 'SELF' && !isGroup ? 'for you' : 'for everyone'} · ${PIN_DURATIONS.find(d => d.id === duration)?.label}`);
      onPinned?.();
      close();
    } else if (r.reason === 'limit') setLimit(true);
    else Toast.error(pinFailureCopy(r.reason));
  };

  if (!canPin) {
    return (
      <GroupSheet visible={visible} onClose={close}>
        <View style={{ alignItems: 'center', paddingHorizontal: 24 }}>
          <PinIcon size={26} color={c.textPrimary} />
          <Text style={[type.headline, { color: c.textPrimary, marginTop: 12 }]}>Only admins can pin here</Text>
          <Text style={[type.sub, { color: c.textSecondary, marginTop: 4, textAlign: 'center' }]}>
            {adminNames.length ? `Ask ${adminNames.slice(0, 2).join(' or ')} to pin this message.` : 'Ask an admin to pin this message.'} You can still copy or forward it.
          </Text>
        </View>
        <SheetButtons primary={{ title: 'OK', onPress: close }} />
      </GroupSheet>
    );
  }
  if (limit) {
    return (
      <GroupSheet visible={visible} onClose={close}>
        <SheetTitle title="You have 5 pins already" body={oldest ? `Pinning this will unpin the oldest one: “${oldest.length > 80 ? `${oldest.slice(0, 80)}…` : oldest}”.` : 'Pinning this will unpin the oldest one.'} />
        <SheetButtons primary={{ title: 'Pin and replace oldest', onPress: () => submit(true), loading: busy }} secondary={{ title: 'Manage pinned messages', onPress: () => { close(); onManage?.(); } }} />
      </GroupSheet>
    );
  }
  return (
    <GroupSheet visible={visible} onClose={close}>
      <SheetTitle title="Pin message" />
      <View style={{ marginHorizontal: 22, marginBottom: 6, padding: 12, borderRadius: 14, backgroundColor: c.cardBg }}>
        <Text style={[type.caption, { color: c.primaryStrong, fontWeight: '700' }]}>{message.senderName}</Text>
        <PlaceText source={message.text} style={[type.sub, { color: c.textPrimary }]} numberOfLines={2} />
      </View>
      {isGroup ? (
        <View style={{ flexDirection: 'row', gap: 10, marginHorizontal: 22, marginTop: 6 }}>
          <Users size={18} color={c.textSecondary} />
          <Text style={[type.sub, { color: c.textSecondary, flex: 1 }]}>Pinned for everyone in the group. They see that you pinned it.</Text>
        </View>
      ) : (
        <>
          <SectionLabel>Who Sees It</SectionLabel>
          <Group>
            <Row first title="For Everyone" subtitle={`${peerName ?? 'They'} sees it pinned too`} chevron={false} onPress={() => setScope('EVERYONE')} right={<RadioMark on={scope === 'EVERYONE'} />} />
            <Row title="Just Me" subtitle={`Only you. ${peerName ?? 'They'} is not told`} chevron={false} onPress={() => setScope('SELF')} right={<RadioMark on={scope === 'SELF'} />} />
          </Group>
        </>
      )}
      <SectionLabel>Keep It Pinned For</SectionLabel>
      <Segments options={PIN_DURATIONS.map(d => ({ value: d.id, label: d.label }))} value={duration} onChange={v => setDuration(v as PinDuration)} />
      <View style={{ height: 10 }} />
      <SheetButtons primary={{ title: isGroup || scope === 'EVERYONE' ? 'Pin for everyone' : 'Pin for me', onPress: () => submit(), loading: busy }} secondary={{ title: 'Cancel', onPress: close }} />
    </GroupSheet>
  );
}
