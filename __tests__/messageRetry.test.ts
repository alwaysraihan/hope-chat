import { captionStep, localFileExists, retryPlan } from '../src/utils/messageRetry';

describe('retry plan', () => {
  it('re-uploads failed media instead of sending its empty text', () => {
    expect(retryPlan({ text: '', media: { type: 'image', localUri: 'file:///a.jpg' } })).toEqual({
      kind: 'media',
      type: 'image',
      uri: 'file:///a.jpg',
    });
    expect(retryPlan({ text: '', media: { type: 'video', localUri: 'file:///a.mp4' } }).kind).toBe('media');
    expect(retryPlan({ text: '', media: { type: 'voice', localUri: '/a.m4a' } }).kind).toBe('voice');
    expect(retryPlan({ text: '', media: { type: 'image' } }).kind).toBe('missing');
  });

  it('leaves text retry as it was', () => {
    expect(retryPlan({ text: 'hi' }).kind).toBe('text');
  });
});

describe('local file check', () => {
  const fs = {
    exists: jest.fn(async (p: string) => p === '/dir/my photo.jpg'),
    stat: jest.fn(async (p: string) => {
      if (p !== 'content://media/1') throw new Error('gone');
      return {};
    }),
  };

  it('resolves file and content uris, and treats errors as missing', async () => {
    expect(await localFileExists('file:///dir/my%20photo.jpg', fs)).toBe(true);
    expect(await localFileExists('/dir/my photo.jpg', fs)).toBe(true);
    expect(await localFileExists('file:///dir/gone.jpg', fs)).toBe(false);
    expect(await localFileExists('content://media/1', fs)).toBe(true);
    expect(await localFileExists('content://media/2', fs)).toBe(false);
  });
});

describe('caption of a failed batch', () => {
  it('is created once, retried only if it failed', () => {
    expect(captionStep({ text: 'x' }, [])).toBe('send');
    const held = { text: 'x', messageId: 'c1' };
    expect(captionStep(held, [{ _id: 'c1', failed: true }])).toBe('retry');
    expect(captionStep(held, [{ _id: 'c1' }])).toBe('none');
    expect(captionStep(held, [])).toBe('none');
  });
});
