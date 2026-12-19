import React, { useCallback, useEffect, useState } from 'react';
import { Clipboard, ScrollView, Text, View } from 'react-native';
import RNShare from 'react-native-share';
import QRCode from 'react-native-qrcode-svg';
import { Check, Copy, Link as LinkIcon, QrCode, Send } from 'lucide-react-native';
import { useColors } from '../hooks/useColors';
import { Button, Chip, Group, IconButton, NavHeader, Row, SectionLabel, type } from '../ui';
import { Dialog } from '../components/AppDialog';
import { Toast } from '../components/Toast';
import { GroupSheet, SheetButtons, SheetTitle } from '../components/group/GroupSheet';
import { useGroup } from '../components/group/useGroup';
import { generateGroupInviteLink, revokeGroupInviteLink } from '../services/groupService';
import { getGroupPermissions, getInviteLimits, inviteSummary, setInviteLimits, updateGroupPermissions, type InviteLimits } from '../services/v2/groupAdmin';

const DAYS: (number | null)[] = [1, 7, 30, null];
const USES: (number | null)[] = [1, 5, 10, 50, 100, null];

/**
 * grpinvite, grpinvitecopied, grpinviteqr, grpinviteset, grpresetlink.
 * Route: GroupInvite { groupId, conversationId? }
 * QR: react-native-qrcode-svg, black modules on a white quiet zone in both themes so it always scans.
 */
const GroupInviteScreen = ({ navigation, route }: any) => {
  const { groupId } = route.params;
  const c = useColors();
  const g = useGroup(groupId);
  const [link, setLink] = useState<string | null>(null);
  const [busy, setBusy] = useState(true);
  const [copied, setCopied] = useState(false);
  const [limits, setLimits] = useState<InviteLimits & { joined: number }>({ expiresDays: null, maxUses: null, joined: 0 });
  const [draft, setDraft] = useState<InviteLimits>({ expiresDays: null, maxUses: null });
  const [sheet, setSheet] = useState<'none' | 'limits' | 'qr'>('none');
  const [approve, setApprove] = useState(false);

  const make = useCallback(async () => {
    if (!g.token) return;
    setBusy(true);
    const r = await generateGroupInviteLink(groupId, g.token);
    setLink(r?.link ?? null);
    setBusy(false);
  }, [groupId, g.token]);
  useEffect(() => { void make(); }, [make]);
  useEffect(() => { void getInviteLimits(groupId).then(setLimits); void getGroupPermissions(groupId).then(p => setApprove(p.approveNewMembers)); }, [groupId]);

  const copy = () => { if (!link) return; Clipboard.setString(link); setCopied(true); Toast.success('Link copied to clipboard'); setTimeout(() => setCopied(false), 2500); };
  const share = async () => {
    if (!link) return;
    try { await RNShare.open({ message: `Join "${g.info?.name ?? 'my group'}" on HopeChat:\n${link}`, failOnCancel: false }); } catch { /* cancelled */ }
  };
  const reset = () => Dialog.alert('Reset the invite link?', 'The old link stops working at once. People already in the group stay. A new link is made for you.', [
    { text: 'Reset link', style: 'destructive', onPress: async () => {
      if (!g.token) return;
      await revokeGroupInviteLink(groupId, g.token);
      await make();
      Toast.success('New link created');
    } },
    { text: 'Cancel', style: 'cancel' },
  ]);
  const saveLimits = async () => {
    const r = await setInviteLimits(groupId, draft);
    if (r.ok) { setLimits(l => ({ ...l, ...draft })); setSheet('none'); Toast.success('Limits saved'); } else Toast.error('Link limits are not available yet');
  };
  const toggleApprove = async (v: boolean) => {
    const r = await updateGroupPermissions(groupId, { approveNewMembers: v });
    if (r.ok) setApprove(v); else Toast.error('Not available yet');
  };

  const expiryText = limits.expiresDays == null ? 'Never' : `${limits.expiresDays} day${limits.expiresDays === 1 ? '' : 's'}`;
  return (
    <View style={{ flex: 1, backgroundColor: c.background }}>
      <NavHeader title="Invite link" onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
        <View style={{ marginHorizontal: 14, padding: 16, borderRadius: 22, backgroundColor: c.cardBg, alignItems: 'center' }}>
          <Text style={[type.caption, { color: c.textSecondary }]}>Anyone with this link can ask to join</Text>
          <Text selectable style={[type.headline, { color: c.textPrimary, marginVertical: 10, textAlign: 'center' }]}>{busy ? 'Making link…' : link ?? 'Could not make a link'}</Text>
          <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <View style={{ flex: 1 }}><Button style={copied ? { backgroundColor: '#15845A' } : undefined} title={copied ? 'Copied' : 'Copy link'} onPress={copy} disabled={!link} icon={copied ? <Check size={18} color="#fff" strokeWidth={3} /> : <Copy size={18} color="#fff" />} /></View>
            <IconButton label="Share link" tint={c.surface} icon={<Send size={20} color={c.textPrimary} />} onPress={share} />
            <IconButton label="Show QR code" tint={c.surface} icon={<QrCode size={20} color={c.textPrimary} />} onPress={() => setSheet('qr')} />
          </View>
          {!link && !busy ? <View style={{ marginTop: 8 }}><Button title="Try again" variant="plain" onPress={make} /></View> : null}
        </View>
        <SectionLabel>Link settings</SectionLabel>
        <Group>
          <Row first title="Expires" value={expiryText} onPress={() => { setDraft({ expiresDays: limits.expiresDays, maxUses: limits.maxUses }); setSheet('limits'); }} />
          <Row title="Use limit" value={limits.maxUses == null ? 'No limit' : String(limits.maxUses)} onPress={() => { setDraft({ expiresDays: limits.expiresDays, maxUses: limits.maxUses }); setSheet('limits'); }} />
          <Row title="Approve people who join" subtitle="Admins decide. Same switch as Group permissions" toggle={{ value: approve, onChange: toggleApprove }} />
        </Group>
        {limits.joined ? <Text style={[type.caption, { color: c.textSecondary, marginHorizontal: 30, marginTop: 6 }]}>{`${limits.joined} people joined with this link.`}</Text> : null}
        <View style={{ height: 18 }} />
        <Group><Row first icon={<LinkIcon size={18} color="#fff" />} iconBg={c.error} title="Reset link" subtitle="The old link stops working" destructive chevron={false} onPress={reset} /></Group>
      </ScrollView>

      <GroupSheet visible={sheet === 'limits'} onClose={() => setSheet('none')}>
        <SheetTitle title="Link limits" />
        <SectionLabel>Expires after</SectionLabel>
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 16 }}>
          {DAYS.map(d => <Chip key={String(d)} label={d == null ? 'Never' : `${d} day${d === 1 ? '' : 's'}`} active={draft.expiresDays === d} onPress={() => setDraft(x => ({ ...x, expiresDays: d }))} />)}
        </View>
        <SectionLabel>Use limit</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 16 }}>
          {USES.map(u => <Chip key={String(u)} label={u == null ? 'No limit' : String(u)} active={draft.maxUses === u} onPress={() => setDraft(x => ({ ...x, maxUses: u }))} />)}
        </View>
        <Text style={[type.sub, { color: c.textPrimary, margin: 16 }]}>{inviteSummary(draft)}</Text>
        <SheetButtons primary={{ title: 'Save limits', onPress: saveLimits }} secondary={{ title: 'Cancel', onPress: () => setSheet('none') }} />
      </GroupSheet>

      <GroupSheet visible={sheet === 'qr'} onClose={() => setSheet('none')}>
        <SheetTitle title="QR code" />
        {link ? (
          <View style={{ alignItems: 'center', paddingVertical: 8 }}>
            <View accessible accessibilityRole="image" accessibilityLabel="QR code for the group invite link" style={{ padding: 12, borderRadius: 16, backgroundColor: '#FFFFFF' }}>
              <QRCode value={link} size={200} color="#000000" backgroundColor="#FFFFFF" ecl="M" quietZone={4} />
            </View>
          </View>
        ) : null}
        <View style={{ alignItems: 'center', paddingHorizontal: 22, paddingBottom: 4 }}>
          <Text style={[type.headline, { color: c.textPrimary }]}>{g.info?.name ?? 'Group'}</Text>
          <Text style={[type.caption, { color: c.textSecondary, marginTop: 2, textAlign: 'center' }]}>Scan with the HopeChat or phone camera to ask to join</Text>
        </View>
        <SheetButtons primary={{ title: 'Share QR code', onPress: share }} secondary={{ title: 'Close', onPress: () => setSheet('none') }} />
      </GroupSheet>
    </View>
  );
};
export default GroupInviteScreen;
