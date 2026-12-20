
import { API_BASE_URL } from '../config/env';
import { blockHopeChatUser } from './chatService';

import { Dialog } from '../components/AppDialog';
/**
 * Report a person (optionally a specific message) for objectionable content or
 * abuse. Reports go to the moderation team, who act within 24 hours: the
 * content is removed and the person who posted it is removed from the service.
 *
 * App Review guideline 1.2: users must be able to flag objectionable content
 * and block abusive users. Both are offered here in one flow.
 */

export const REPORT_REASONS = [
  'Harassment or bullying',
  'Hate speech or symbols',
  'Nudity or sexual content',
  'Violence or threats',
  'Scam, spam or fraud',
  'Something else',
];

export async function sendReport(
  token: string,
  userId: string,
  reason: string,
  description: string,
): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ type: 'USER', targetId: userId, reason, description: description.slice(0, 2000) }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export function reportUserFlow(opts: {
  token: string | null | undefined;
  userId: string | null | undefined;
  name: string;
  /** The message being reported, when reporting from a message. */
  message?: { id: string; text?: string | null } | null;
  /** Chat to block in, so "Report and block" also blocks. */
  chatId?: string | number | null;
  useV2?: boolean;
  onBlocked?: () => void;
}): void {
  const { token, userId, name } = opts;
  if (!token || !userId) {
    Dialog.alert('Could not report', 'Please try again in a moment.');
    return;
  }
  Dialog.alert(
    opts.message ? 'Report message' : `Report ${name}`,
    'Why are you reporting? Our team reviews every report within 24 hours.',
    [
      ...REPORT_REASONS.map(reason => ({
        text: reason,
        onPress: async () => {
          const description = opts.message
            ? `HopeChat message ${opts.message.id}${opts.message.text ? `: ${opts.message.text}` : ''}`
            : `HopeChat chat${opts.chatId != null ? ` ${opts.chatId}` : ''}`;
          const ok = await sendReport(token, userId, reason, description);
          if (!ok) {
            Dialog.alert('Could not report', 'Please check your connection and try again.');
            return;
          }
          const buttons: Array<{ text: string; style?: 'cancel' | 'destructive'; onPress?: () => void }> = [
            { text: 'Done', style: 'cancel' },
          ];
          if (opts.chatId != null) {
            buttons.unshift({
              text: `Block ${name}`,
              style: 'destructive',
              onPress: async () => {
                const blocked = await blockHopeChatUser(opts.chatId!, token, opts.useV2);
                if (blocked) opts.onBlocked?.();
                else Dialog.alert('Could not block', 'Please try again.');
              },
            });
          }
          Dialog.alert(
            'Thanks for reporting',
            `We review reports within 24 hours and remove content and accounts that break our rules.${opts.chatId != null ? ` You can also block ${name} so they can't message or call you.` : ''}`,
            buttons,
          );
        },
      })),
      { text: 'Cancel', style: 'cancel' },
    ],
  );
}
