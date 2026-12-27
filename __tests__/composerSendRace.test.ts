import { isDoubleSend, reconcileAfterSend, SEND_CLEAR_RACE_MS } from '../src/components/message/composerSendRace';

describe('reconcileAfterSend', () => {
  const sent = { text: 'Quick2', at: 1000 };

  it('drops the already-sent text when the field ignored the clear', () => {
    expect(reconcileAfterSend('Quick2Quick3', sent, 1200)).toEqual({ text: 'Quick3', pending: sent });
  });

  it('keeps dropping it while letters are still arriving', () => {
    const a = reconcileAfterSend('Quick2Q', sent, 1100);
    const b = reconcileAfterSend('Quick2Qu', a.pending, 1150);
    expect([a.text, b.text]).toEqual(['Q', 'Qu']);
  });

  it('drops the space left between the sent and the new text', () => {
    expect(reconcileAfterSend('Quick2 next', sent, 1200).text).toBe('next');
  });

  it('leaves new typing alone when the clear worked', () => {
    expect(reconcileAfterSend('Q', sent, 1200)).toEqual({ text: 'Q', pending: null });
  });

  it('lets the same short message be typed again', () => {
    const emoji = { text: '😂', at: 1000 };
    expect(reconcileAfterSend('😂', emoji, 1100).text).toBe('😂');
  });

  it('stops looking after the first report', () => {
    const first = reconcileAfterSend('h', { text: 'ha', at: 1000 }, 1100);
    expect(first.pending).toBeNull();
    expect(reconcileAfterSend('hah', first.pending, 1200).text).toBe('hah');
  });

  it('does nothing once the window has passed', () => {
    expect(reconcileAfterSend('Quick2Quick3', sent, 1000 + SEND_CLEAR_RACE_MS + 1).text).toBe('Quick2Quick3');
  });

  it('passes text through with no send pending', () => {
    expect(reconcileAfterSend('hello', null, 0)).toEqual({ text: 'hello', pending: null });
  });
});

describe('isDoubleSend', () => {
  const last = { text: 'hi', at: 1000 };
  it('blocks the same text twice in a quick double tap', () => expect(isDoubleSend('hi', last, 1300)).toBe(true));
  it('blocks the quick reaction straight after a send', () => expect(isDoubleSend('', last, 1300)).toBe(true));
  it('lets a different message through at once', () => expect(isDoubleSend('there', last, 1300)).toBe(false));
  it('lets the same text through after the window', () => expect(isDoubleSend('hi', last, 1800)).toBe(false));
});
