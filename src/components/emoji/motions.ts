/** How each emoji moves. The movement says the same thing as the picture: a heart beats, a hand waves, a bus drives. */
export type Motion = 'laugh' | 'sob' | 'beat' | 'wave' | 'spin' | 'flicker' | 'breathe' | 'float' | 'shake' | 'pop' | 'drive' | 'nod' | 'swing';

const LIST: Record<Motion, string> = {
  laugh: '😂 🤣 😆 😄 😁 😀 😃 🤭 😜 🤪 😝 😅',
  sob: '😭 😢 🥺 😩 😱 😨 🥶 💔 🥲',
  beat: '❤ 🧡 💛 💚 💙 💜 🩷 🖤 ❤‍🔥 💕 💖 💝 😍 🥰 😘 🫶 💋 🫂 🤗',
  wave: '👋 🤙 👏 ✋ 💪 ✍',
  spin: '☀ 🌸 🌺 ⚽ 🎆 🌟 ⭐ 💥',
  flicker: '🔥 🪔 ✨',
  breathe: '😴 💤 😌 🌙 🥱 🫠 😔 😞 🙏 🤲 😇 🥵',
  float: '🎈 👻 🦋 🌧 ☔ 🍵 ☕ 🪷 🎵 🎶 🚤',
  shake: '😡 😠 😤 😈 👊 ⏰ 📞 📱 ❌ ❗ 🤯 💀 🤖',
  pop: '🎉 🎊 🥳 🤩 🎂 🎁 🏆 👑 💯 ✅ 📸 😮 😳 💰 👀',
  drive: '🛺 🚌 🚆 ✈ 🐅 🐟',
  nod: '👍 👌 🤝 👇 👆 ☝ 🫡 🙂 😉 😎 😊 ☺ 😋',
  swing: '',
};
const OF = new Map<string, Motion>(Object.entries(LIST).flatMap(([m, list]) => list.split(' ').filter(Boolean).map((e): [string, Motion] => [e, m as Motion])));

export const motionOf = (emoji: string): Motion => OF.get(emoji.replace(/[\uFE0F\u{1F3FB}-\u{1F3FF}]/gu, '')) ?? 'swing';
/** One round in milliseconds. */
export const ROUND: Record<Motion, number> = {
  laugh: 520, sob: 420, beat: 900, wave: 700, spin: 2400, flicker: 600, breathe: 2600, float: 2000, shake: 420, pop: 1000, drive: 1300, nod: 800, swing: 1100,
};
