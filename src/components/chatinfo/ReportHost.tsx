import React, { useEffect, useState } from 'react';
import ReportSheet from './ReportSheet';
import { Dialog } from '../AppDialog';
import { Toast } from '../Toast';
import { blockHopeChatUser } from '../../services/chatService';
import { registerReportHost, sendReport, type ReportRequest } from '../../services/reportAbuse';

/** Shows the report sheet for `reportUserFlow`. Mount once, next to DialogHost. */
export default function ReportHost() {
  const [request, setRequest] = useState<ReportRequest | null>(null);
  const [visible, setVisible] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(
    () =>
      registerReportHost(r => {
        setRequest(r);
        setSending(false);
        setVisible(true);
      }),
    [],
  );

  if (!request) return null;

  const submit = async (reason: string, alsoBlock: boolean, includeMessages: boolean) => {
    setSending(true);
    const { token, userId, message, chatId } = request;
    const description = message
      ? `HopeChat message ${message.id}${message.text ? `: ${message.text}` : ''}`
      : `HopeChat chat${chatId != null ? ` ${chatId}` : ''}`;
    const ok = await sendReport(token, userId, reason, description, includeMessages ? request.messages : undefined);
    if (!ok) {
      setSending(false);
      Dialog.alert('Could not report', 'Please check your connection and try again.');
      return;
    }
    let blockFailed = false;
    if (alsoBlock && chatId != null) {
      const blocked = await blockHopeChatUser(chatId, token, request.useV2).catch(() => false);
      if (blocked) request.onBlocked?.();
      else blockFailed = true;
    }
    setSending(false);
    setVisible(false);
    Toast.success(blockFailed ? 'Report sent. We could not block them, try Block.' : 'Report sent to HopeChat for review.');
  };

  return (
    <ReportSheet
      // A fresh sheet per request: no reason or checkbox carried over from the last one.
      key={request.key}
      visible={visible}
      title={request.message ? 'Report message' : undefined}
      name={request.name}
      canBlock={request.chatId != null}
      messageCount={request.messages?.length ?? 0}
      submitting={sending}
      onClose={() => { if (!sending) setVisible(false); }}
      onSubmit={submit}
    />
  );
}
