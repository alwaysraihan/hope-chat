import { signInChoices } from '../src/utils/signInChoices';

const amy = { userId: '1' };
const bob = { userId: '2' };

test('the Hopenity account comes first even when it is already saved here', () => {
  expect(signInChoices('2', [amy, bob])).toEqual({ primaryId: '2', others: [amy] });
});

test('a Hopenity account not saved yet leaves the saved ones below it', () => {
  expect(signInChoices('9', [amy])).toEqual({ primaryId: '9', others: [amy] });
});

test('without Hopenity the last used account comes first; with nobody, ask to sign in', () => {
  expect(signInChoices(null, [bob, amy])).toEqual({ primaryId: '2', others: [amy] });
  expect(signInChoices(null, [])).toEqual({ primaryId: null, others: [] });
});
