import React, { useEffect, useState } from 'react';
import { CheckCheck } from 'lucide-react-native';
import { Row } from '../../ui';
import { Toast } from '../Toast';
import { useAppSelector } from '../../hooks/redux';
import { selectAuthToken } from '../../redux/features/auth/authSlice';
import { areChatReceiptsOn, setChatReceiptsOn } from '../../services/chatPrefs';
import { fetchChatReadReceipts, patchChatReadReceipts } from '../../services/userSettingsService';

/** "Read receipts" switch for one chat (1:1 or group). */
export default function ReadReceiptsRow({ conversationId, v2, first }: { conversationId: string; v2: boolean; first?: boolean }) {
  const token = useAppSelector(selectAuthToken);
  const [on, setOn] = useState(() => areChatReceiptsOn(conversationId, v2));
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!token) return undefined;
    let cancelled = false;
    void fetchChatReadReceipts(conversationId, token, v2).then(remote => {
      if (cancelled || remote === null) return;
      setChatReceiptsOn(conversationId, v2, remote);
      setOn(remote);
    });
    return () => { cancelled = true; };
  }, [token, conversationId, v2]);

  const change = async (next: boolean) => {
    if (!token) return;
    setSaving(true);
    setOn(next);
    const ok = await patchChatReadReceipts(conversationId, next, token, v2);
    setSaving(false);
    if (ok) {
      setChatReceiptsOn(conversationId, v2, next);
    } else {
      setOn(!next);
      Toast.error('Could not change read receipts. Try again.');
    }
  };

  return (
    <Row
      first={first}
      icon={<CheckCheck size={18} color="#fff" />}
      iconBg="#0A84FF"
      title="Read receipts"
      subtitle="Off: others can’t see when you’ve read, and you can’t see theirs"
      toggle={{ value: on, onChange: change, disabled: saving }}
    />
  );
}
