import { looksLikeSpam } from '../spamCheck';

describe('looksLikeSpam', () => {
  it.each(['see https://win.example/a', 'call +880 1712-345678', 'free crypto', 'send money to my bKash', 'বিকাশ নাম্বার দিন'])(
    'flags %s',
    text => expect(looksLikeSpam(text)).toBe(true),
  );

  it.each(['Hi, are you coming today?', 'See you at 5.30', 'https://cdn.example.com/a/b.jpg', ''])(
    'passes %s',
    text => expect(looksLikeSpam(text)).toBe(false),
  );
});
