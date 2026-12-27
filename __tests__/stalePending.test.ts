import { settleStalePending } from '../src/services/stalePending';

const msg = (id: string, at: number, extra: Record<string, unknown> = {}) =>
  ({ _id: id, text: id, createdAt: new Date(at), user: { _id: 'me' }, ...extra }) as any;

describe('settleStalePending', () => {
  const started = 10_000;

  it('marks a send cut off by the app closing as failed, so it can be retried', () => {
    const [m] = settleStalePending([msg('a', 5_000, { pending: true })], started);
    expect(m).toMatchObject({ pending: false, failed: true });
  });

  it('leaves a send from this run alone', () => {
    const [m] = settleStalePending([msg('b', 12_000, { pending: true })], started);
    expect(m).toMatchObject({ pending: true });
    expect(m.failed).toBeUndefined();
  });

  it('leaves delivered messages alone', () => {
    const one = msg('c', 5_000);
    expect(settleStalePending([one], started)[0]).toBe(one);
  });
});
