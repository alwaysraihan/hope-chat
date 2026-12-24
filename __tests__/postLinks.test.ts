import { findPostLink } from '../src/utils/postLinks';
import { fetchHopenityPost, peekHopenityPost } from '../src/services/hopenityPostService';

describe('findPostLink', () => {
  it.each([
    ['https://hopenity.com/post/1020345', '1020345'],
    ['https://www.hopenity.com/post/1020345/?ref=share#x', '1020345'],
    ['hopenity.com/feels/cmy1abc', 'cmy1abc'],
    ['https://hopenity.com/reel/7', '7'],
    ['hopenity://hopenity.com/post_id/9', '9'],
  ])('reads %s', (text, id) => expect(findPostLink(text)?.postId).toBe(id));

  it('keeps the words around the link and drops the full stop', () => {
    expect(findPostLink('দেখুন https://hopenity.com/post/5. দারুণ')).toEqual({
      url: 'https://hopenity.com/post/5',
      postId: '5',
      before: 'দেখুন',
      after: '. দারুণ',
    });
  });

  it.each([
    'https://evilhopenity.com/post/1',
    'https://hopenity.com.evil.io/post/1',
    'https://other.com/?u=https://hopenity.com/post/1',
    'https://hopenity.com/rupkotha',
    'https://hopenity.com/post/',
    '',
  ])('ignores %s', text => expect(findPostLink(text)).toBeNull());
});

describe('fetchHopenityPost', () => {
  const answer = (status: number, body?: unknown) =>
    Promise.resolve({ ok: status === 200, status, json: () => Promise.resolve(body) } as Response);

  it('reads a video post once and remembers it', async () => {
    const fetchMock = jest.fn(() =>
      answer(200, {
        responseObject: {
          id: 11,
          content: 'hi',
          media_type: 'VIDEO',
          media_url: 'https://cdn/x.m3u8',
          thumbnail_url: 'https://cdn/x.webp',
          media_width: 1080,
          media_height: 1920,
          user: { name: 'A', is_verified: true },
        },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const [a, b] = await Promise.all([fetchHopenityPost('11'), fetchHopenityPost('11')]);
    expect(a).toBe(b);
    expect(a).toMatchObject({ videoUrl: 'https://cdn/x.m3u8', aspectRatio: 0.5625, authorVerified: true, sensitive: false });
    await fetchHopenityPost('11');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('remembers a missing post but asks again after a server error', async () => {
    globalThis.fetch = jest.fn(() => answer(404)) as unknown as typeof fetch;
    expect(await fetchHopenityPost('12')).toBeNull();
    expect(peekHopenityPost('12')).toBeNull();
    globalThis.fetch = jest.fn(() => answer(429)) as unknown as typeof fetch;
    expect(await fetchHopenityPost('13')).toBeNull();
    expect(peekHopenityPost('13')).toBeUndefined();
  });
});
