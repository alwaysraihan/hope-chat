import { canUsePassword, codeDigits, codeGroups, codeLines, passwordStrength } from '../src/utils/backupSecret';

test('short and easy passwords are refused', () => {
  expect(passwordStrength('Abc12')).toBe('short');
  for (const p of ['12345678', 'aaaaaaaa', 'password1', 'qwerty12', 'hopechat1', '98765432']) expect([p, passwordStrength(p)]).toEqual([p, 'weak']);
  expect(canUsePassword('password1')).toBe(false);
});

test('ordinary and long passwords are fine, in Bangla too', () => {
  expect(passwordStrength('mangotea7')).toBe('good');
  expect(passwordStrength('blue river mango')).toBe('strong');
  expect(passwordStrength('River-Tea-27')).toBe('strong');
  expect(canUsePassword('আমার সোনার বাংলা')).toBe(true);
});

test('a code can be typed or pasted in any form', () => {
  const code = '0123-4567-8901-2345-6789-0123-4567-8901-2345-6789-0123-4567';
  expect(codeDigits(` ${code}\n`)).toHaveLength(48);
  expect(codeGroups(code)).toHaveLength(12);
  expect(codeGroups(code).join('-')).toBe(code);
  expect(codeDigits('০১২৩ ৪৫')).toBe('012345');
  expect(codeDigits(code + '99')).toHaveLength(48);
  expect(codeLines(code).split('\n')).toHaveLength(3);
  expect(codeDigits(codeLines(code))).toBe(codeDigits(code));
});
