import { clockText, fitInside, keepInside, pulledAway, settlePage } from '../src/utils/mediaPager';
import { chatMediaItems } from '../src/services/chatMediaItems';

test('a swipe goes to the next one, and past the first or last it closes', () => {
  expect(settlePage(1, 3, -200, 0, 400)).toBe(2);
  expect(settlePage(1, 3, 200, 0, 400)).toBe(0);
  expect(settlePage(2, 3, -200, 0, 400)).toBe('close');
  expect(settlePage(0, 3, 200, 0, 400)).toBe('close');
  expect(settlePage(0, 1, -30, -900, 400)).toBe('close');
});

test('a small or taken-back swipe stays', () => {
  expect(settlePage(2, 3, -60, -100, 400)).toBe(2);
  expect(settlePage(1, 3, -200, 900, 400)).toBe(1);
  expect(settlePage(0, 1, 0, 0, 400)).toBe(0);
});

test('a long pull or a quick flick up or down closes', () => {
  expect(pulledAway(140, 0)).toBe(true);
  expect(pulledAway(-40, -1200)).toBe(true);
  expect(pulledAway(40, -1200)).toBe(false);
  expect(pulledAway(60, 100)).toBe(false);
});

test('a zoomed picture never shows black where there is picture left', () => {
  expect(fitInside(1000, 2000, 400, 800)).toEqual({ w: 400, h: 800 });
  expect(fitInside(2000, 1000, 400, 800)).toEqual({ w: 400, h: 200 });
  expect(keepInside(999, 400, 2, 400)).toBe(200);
  expect(keepInside(-50, 200, 2, 800)).toBe(-0);
  expect([clockText(5), clockText(65), clockText(3661), clockText(NaN)]).toEqual(['0:05', '1:05', '1:01:01', '0:00']);
});

test('the chat gives its photos and videos in order, without deleted, unfinished or other kinds', () => {
  const rows = [
    { _id: 1, user: { _id: 'me', name: 'M' }, media: { type: 'image', url: 'a.jpg' }, createdAt: 1000 },
    { _id: 2, user: { _id: 'x', name: 'Rahim' }, media: { type: 'voice', url: 'v.m4a' } },
    { _id: 3, user: { _id: 'x', name: 'Rahim' }, media: { type: 'video', remoteUri: 'b.mp4', thumbnail: 't.jpg' } },
    { _id: 4, user: { _id: 'me' }, media: { type: 'image', localUri: 'c.jpg', uploading: true } },
    { _id: 5, user: { _id: 'x' }, deleted: true, media: { type: 'image', url: 'd.jpg' } },
    { _id: 6, text: 'hi' },
  ];
  expect(chatMediaItems(rows, 'me', 'You').map(i => [i.id, i.type, i.url, i.title])).toEqual([['1', 'image', 'a.jpg', 'You'], ['3', 'video', 'b.mp4', 'Rahim']]);
});
