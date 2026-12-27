import { waitForTurn } from '../src/context/waitForTurn';

describe('waitForTurn', () => {
  it('posts in send order even when a later message is ready first', async () => {
    const posted: string[] = [];
    let tail: Promise<void> = Promise.resolve();
    const send = (id: string, sealMs: number) => {
      const before = tail;
      let release!: () => void;
      tail = new Promise<void>(r => { release = r; });
      return (async () => {
        await new Promise(r => setTimeout(r, sealMs));
        await waitForTurn(before);
        posted.push(id);
        release();
      })();
    };
    await Promise.all([send('one', 30), send('two', 1), send('three', 10)]);
    expect(posted).toEqual(['one', 'two', 'three']);
  });

  it('goes on after the one before fails', async () => {
    await expect(waitForTurn(Promise.reject(new Error('x')))).resolves.toBeUndefined();
  });

  it('stops waiting for a stuck send after the timeout', async () => {
    const start = Date.now();
    await waitForTurn(new Promise(() => {}), 20);
    expect(Date.now() - start).toBeGreaterThanOrEqual(15);
  });
});
