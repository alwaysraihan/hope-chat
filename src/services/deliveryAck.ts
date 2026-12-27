import { API_BASE_URL } from '../config/env';

/**
 * Tells the server a message push reached this phone, so the sender sees Delivered while the app is closed.
 * The push carries a signed ticket, so this needs no login. iPhone does the same in NotificationService.swift.
 */
export async function confirmPushDelivered(data: Record<string, string>): Promise<void> {
  const ticket = data.delivery_ticket;
  if (!ticket) return;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), 8000);
  try {
    await fetch(`${API_BASE_URL.replace(/\/+$/, '')}/api/v2/chats/delivered`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
      signal: stop.signal,
    });
  } catch {
    // Opening the app says the same later.
  } finally {
    clearTimeout(timer);
  }
}
