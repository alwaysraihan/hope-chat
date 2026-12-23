
import { API_BASE_URL } from '../config/env';
import { Dialog } from '../components/AppDialog';
import type { ReportedMessage } from './reportTranscript';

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
  /** The last messages of the chat, only when the reporter agreed to send them. */
  messages?: ReportedMessage[],
): Promise<boolean> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/v1/reports`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({
        type: 'USER',
        targetId: userId,
        reason,
        description: description.slice(0, 2000),
        ...(messages?.length ? { messages } : {}),
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export type ReportRequest = {
  key: number;
  token: string;
  userId: string;
  name: string;
  /** The message being reported, when reporting from a message. */
  message?: { id: string; text?: string | null } | null;
  /** Chat to block in; without it the sheet has no "Also block". */
  chatId?: string | number | null;
  useV2?: boolean;
  onBlocked?: () => void;
  messages?: ReportedMessage[];
};

let host: ((r: ReportRequest) => void) | null = null;
let nextKey = 1;

export function registerReportHost(show: (r: ReportRequest) => void): () => void {
  host = show;
  return () => {
    if (host === show) host = null;
  };
}

export function reportUserFlow(
  opts: Omit<ReportRequest, 'key' | 'token' | 'userId'> & {
    token: string | null | undefined;
    userId: string | null | undefined;
  },
): void {
  const { token, userId } = opts;
  if (!token || !userId || !host) {
    Dialog.alert('Could not report', 'Please try again in a moment.');
    return;
  }
  host({ ...opts, token, userId, key: nextKey++ });
}
