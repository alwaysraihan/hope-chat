import { banglishPhrase } from '../src/services/v2/interactiveCore';

test('offers বাংলা only for clear Banglish', () => {
  expect(banglishPhrase('ami ashbo')).toBe('আমি আসবো');
  expect(banglishPhrase('Ami bhalo achi.')).toBe('আমি ভালো আছি.');
});

test('never interrupts English or unknown words', () => {
  for (const t of ['', 'ok', 'call', 'ok call', 'hello there', 'ami hello', '😀']) expect(banglishPhrase(t)).toBeNull();
});
