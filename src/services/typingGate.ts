/**
 * Typing-indicator privacy gate (WhatsApp / Telegram pattern): the setting is
 * reciprocal. If I hide my typing I neither send it nor see anyone else's.
 * The server only stores the preference; this client-side gate is what applies it.
 */
export function shouldEmitTyping(typingIndicatorOn: boolean): boolean {
  return typingIndicatorOn === true;
}

export function shouldShowIncomingTyping(typingIndicatorOn: boolean): boolean {
  return typingIndicatorOn === true;
}
