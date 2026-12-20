/**
 * One place that decides whether a message plays a word effect.
 *
 * Two sources: the words the user saved (Settings → Word effects → custom) and
 * the built-in phrases (Happy birthday, Eid Mubarak, ...). The "Play word
 * effects" switch turns both off; each built-in phrase also has its own switch.
 */
import { matchWordEffect, type WordEffect } from './chatPrefs';
import { getExpressionPrefs, matchWordPreset, type ExpressionPrefs } from './v2/expression';

type Switches = Pick<ExpressionPrefs, 'wordEffectsEnabled' | 'wordEffectsOff'>;

/** The effect a message plays on this device, or null. */
export function effectForText(text: string | null | undefined, prefs: Switches = getExpressionPrefs()): WordEffect | null {
  if (!prefs.wordEffectsEnabled) return null;
  const custom = matchWordEffect(text ?? '');
  if (custom) return custom;
  const preset = matchWordPreset(text ?? '', prefs);
  return preset ? { word: preset.words[0], emoji: preset.emoji } : null;
}

/**
 * The other person's phone matched a word and relayed the emoji. Play it here
 * only if my own switches allow it: the master switch, and the phrase's own
 * switch when the relayed word is one of the built-in phrases.
 */
export function acceptRelayedEffect(word: string | null | undefined, prefs: Switches = getExpressionPrefs()): boolean {
  if (!prefs.wordEffectsEnabled) return false;
  if (!word) return true;
  const preset = matchWordPreset(word, { wordEffectsEnabled: true, wordEffectsOff: [] });
  return !(preset && prefs.wordEffectsOff.includes(preset.id));
}
