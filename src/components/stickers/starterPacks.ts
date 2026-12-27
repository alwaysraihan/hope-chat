import type { StickerRecipe } from './kit';

/** The five packs everyone has. The app carries them as pictures; the admin panel can load them to edit. */
export type StarterSticker = StickerRecipe & { id: string; emoji: string; keywords: string };
export type StarterPack = { id: string; name: string; nameBn: string; stickers: StarterSticker[] };

const C = { pink: '#FF4E8C', red: '#E3123A', orange: '#F07A0F', blue: '#1E74E8', green: '#1FA04B', violet: '#7A4FE0', brown: '#8A5A2B' };
type Rest = Omit<StickerRecipe, 'who'>;
const pack = (who: StickerRecipe['who'], name: string, nameBn: string, list: [string, string, string, Rest][]): StarterPack => ({
  id: who, name, nameBn, stickers: list.map(([id, emoji, keywords, r]) => ({ id: `${who}-${id}`, emoji, keywords, who, ...r })),
});

export const STARTER: StarterPack[] = [
  pack('hope', 'Hope', 'হোপ', [
    ['hi', '👋', 'hi hello hai হাই salam', { eyes: 'happy', mouth: 'laugh', arms: 'wave', word: 'হাই!', wordColor: C.pink, motion: 'wave' }],
    ['love', '❤️', 'love bhalobasa ভালোবাসা', { eyes: 'hearts', mouth: 'smile', arms: 'hug', prop: '❤️', place: 'front', around: '💕', word: 'ভালোবাসি', wordColor: C.red, motion: 'beat' }],
    ['haha', '😂', 'haha laugh hasi হাসি', { eyes: 'tight', mouth: 'laugh', arms: 'hips', lean: -8, word: 'হাহাহা', wordColor: C.orange, motion: 'laugh' }],
    ['thanks', '🙏', 'thanks dhonnobad ধন্যবাদ', { eyes: 'closed', mouth: 'smile', arms: 'hug', prop: '🌸', place: 'side', word: 'ধন্যবাদ', wordColor: C.green, motion: 'nod' }],
    ['ok', '👍', 'ok thik ঠিক আছে', { eyes: 'wink', mouth: 'smile', arms: 'point', prop: '👍', place: 'side', word: 'ঠিক আছে', wordColor: C.blue, motion: 'nod' }],
    ['wow', '😮', 'wow obak অবাক', { eyes: 'stars', mouth: 'oh', arms: 'cheeks', around: '✨', word: 'ওয়াও!', wordColor: C.violet, motion: 'pop' }],
    ['sorry', '🥺', 'sorry shorry সরি maf মাফ', { eyes: 'wet', mouth: 'wavy', arms: 'hug', word: 'সরি', wordColor: C.blue, motion: 'sob' }],
    ['sad', '😢', 'sad cry kanna কান্না mon kharap', { eyes: 'tears', mouth: 'frown', arms: 'down', prop: '🌧️', place: 'back', word: 'মন খারাপ', wordColor: C.blue, motion: 'sob' }],
    ['angry', '😡', 'angry rag রাগ', { color: '#F2545B', eyes: 'angry', mouth: 'frown', arms: 'hips', prop: '💥', place: 'back', blush: false, word: 'রাগ করেছি', wordColor: C.red, motion: 'shake' }],
    ['night', '🌙', 'good night shuvo ratri শুভ রাত্রি', { eyes: 'closed', mouth: 'smile', arms: 'down', prop: '🌙', place: 'back', word: 'শুভ রাত্রি', wordColor: C.violet, motion: 'breathe' }],
    ['party', '🎉', 'congratulations obhinondon অভিনন্দন', { eyes: 'happy', mouth: 'laugh', arms: 'cheer', around: '🎉', word: 'অভিনন্দন', wordColor: C.orange, motion: 'pop' }],
    ['bye', '👋', 'bye বাই', { eyes: 'wink', mouth: 'smile', arms: 'wave', lean: 6, word: 'বাই বাই', wordColor: C.pink, motion: 'wave' }],
  ]),
  pack('biral', 'Mishti Biral', 'মিষ্টি বিড়াল', [
    ['meow', '🐱', 'cat meow biral বিড়াল', { eyes: 'dots', mouth: 'cat', arms: 'wave', word: 'মিঁয়াও', wordColor: C.orange, motion: 'wave' }],
    ['whatever', '🙄', 'whatever para nai প্যারা নাই', { eyes: 'side', mouth: 'flat', arms: 'hips', word: 'প্যারা নাই', wordColor: C.brown, motion: 'swing' }],
    ['please', '🥺', 'please প্লিজ', { eyes: 'wet', mouth: 'cat', arms: 'cheeks', word: 'প্লিইইজ', wordColor: C.pink, motion: 'sob' }],
    ['sleep', '😴', 'sleep ghum ঘুম', { eyes: 'closed', mouth: 'oh', arms: 'down', prop: '💤', place: 'back', word: 'ঘুম পাচ্ছে', wordColor: C.violet, motion: 'breathe' }],
    ['hungry', '🐟', 'hungry khida খিদা ilish ইলিশ', { eyes: 'stars', mouth: 'tongue', arms: 'hold', prop: '🐟', place: 'front', word: 'খিদা লাগছে', wordColor: C.orange, motion: 'pop' }],
    ['uff', '😤', 'uff উফ annoyed', { eyes: 'tight', mouth: 'wavy', arms: 'cheeks', word: 'উফ!', wordColor: C.red, motion: 'shake' }],
    ['love', '😻', 'love cute kiss chumu', { eyes: 'closed', mouth: 'kiss', arms: 'hug', around: '💖', word: 'উম্মাহ', wordColor: C.pink, motion: 'beat' }],
    ['what', '😳', 'what ki কী', { eyes: 'wide', mouth: 'oh', arms: 'down', prop: '❓', place: 'back', word: 'কীইই?', wordColor: C.blue, motion: 'pop' }],
    ['cool', '😎', 'cool joss জোস', { eyes: 'wink', mouth: 'cat', arms: 'hips', prop: '👑', place: 'top', word: 'জোস', wordColor: C.violet, motion: 'nod' }],
    ['call', '📱', 'call phone ফোন', { eyes: 'dots', mouth: 'cat', arms: 'hold', prop: '📱', place: 'side', word: 'ফোন দিও', wordColor: C.green, motion: 'shake' }],
    ['no', '❌', 'no na না', { eyes: 'closed', mouth: 'frown', arms: 'hips', prop: '❌', place: 'side', word: 'একদম না', wordColor: C.red, motion: 'swing' }],
    ['happy', '🎵', 'happy khushi খুশি song gaan', { eyes: 'happy', mouth: 'laugh', arms: 'cheer', around: '🎵', lean: -6, word: 'কী আনন্দ!', wordColor: C.pink, motion: 'laugh' }],
  ]),
  pack('bhalu', 'Bhalu Bhai', 'ভালু ভাই', [
    ['hug', '🤗', 'hug joriye জড়িয়ে', { eyes: 'happy', mouth: 'smile', arms: 'hug', prop: '❤️', place: 'front', word: 'কাছে আসো', wordColor: C.brown, motion: 'beat' }],
    ['miss', '💭', 'miss you মিস ইউ', { eyes: 'wet', mouth: 'smile', arms: 'cheeks', around: '💕', word: 'মিস ইউ', wordColor: C.pink, motion: 'float' }],
    ['tea', '☕', 'tea cha চা', { eyes: 'happy', mouth: 'smile', arms: 'hold', prop: '☕', place: 'front', word: 'চা খাবে?', wordColor: C.brown, motion: 'breathe' }],
    ['rose', '🌹', 'rose flower golap গোলাপ', { eyes: 'dots', mouth: 'smile', arms: 'point', prop: '🌹', place: 'side', word: 'তোমার জন্য', wordColor: C.red, motion: 'nod' }],
    ['bro', '🤝', 'bro bhai ভাই', { eyes: 'wink', mouth: 'laugh', arms: 'point', prop: '👊', place: 'side', word: 'ভাই ভাই', wordColor: C.green, motion: 'pop' }],
    ['birthday', '🎂', 'birthday jonmodin জন্মদিন', { eyes: 'happy', mouth: 'laugh', arms: 'hold', prop: '🎂', place: 'front', around: '🎈', word: 'শুভ জন্মদিন', wordColor: C.pink, motion: 'pop' }],
    ['gift', '🎁', 'gift upohar উপহার', { eyes: 'stars', mouth: 'smile', arms: 'hold', prop: '🎁', place: 'front', word: 'সারপ্রাইজ!', wordColor: C.violet, motion: 'pop' }],
    ['tired', '😩', 'tired klanto ক্লান্ত', { eyes: 'closed', mouth: 'wavy', arms: 'down', lean: 10, word: 'আর পারি না', wordColor: C.blue, motion: 'breathe' }],
    ['strong', '💪', 'strong best of luck শুভকামনা', { eyes: 'dots', mouth: 'smile', arms: 'cheer', prop: '💪', place: 'back', word: 'পারবে তুমি!', wordColor: C.orange, motion: 'pop' }],
    ['cry', '😭', 'cry kanna কান্না', { eyes: 'tears', mouth: 'wavy', arms: 'cheeks', word: 'এ্যাঁ এ্যাঁ', wordColor: C.blue, motion: 'sob' }],
    ['think', '🤔', 'think bhabchi ভাবছি', { eyes: 'side', mouth: 'flat', arms: 'think', prop: '❓', place: 'back', word: 'ভাবছি...', wordColor: C.brown, motion: 'swing' }],
    ['goodnight', '🌙', 'good night ghumao ঘুমাও', { eyes: 'closed', mouth: 'smile', arms: 'hug', prop: '🌙', place: 'back', word: 'ঘুমাও এবার', wordColor: C.violet, motion: 'breathe' }],
  ]),
  pack('chhana', 'Tuk Tuk Chhana', 'টুকটুক ছানা', [
    ['morning', '☀️', 'good morning shuvo shokal শুভ সকাল', { eyes: 'happy', mouth: 'smile', arms: 'cheer', prop: '☀️', place: 'back', word: 'শুভ সকাল', wordColor: C.orange, motion: 'pop' }],
    ['hello', '👋', 'hello হ্যালো', { eyes: 'dots', mouth: 'smile', arms: 'wave', word: 'হ্যালো', wordColor: C.orange, motion: 'wave' }],
    ['yes', '✅', 'yes ha হ্যাঁ', { eyes: 'happy', mouth: 'smile', arms: 'cheer', prop: '✅', place: 'side', word: 'হ্যাঁ হ্যাঁ', wordColor: C.green, motion: 'nod' }],
    ['shy', '😊', 'shy lojja লজ্জা', { eyes: 'closed', mouth: 'smile', arms: 'cheeks', around: '💖', word: 'লজ্জা পাই', wordColor: C.pink, motion: 'swing' }],
    ['egg', '🥚', 'surprise ki holo', { eyes: 'wide', mouth: 'smile', arms: 'down', prop: '🥚', place: 'side', word: 'এটা কী?', wordColor: C.brown, motion: 'pop' }],
    ['study', '📚', 'study pora পড়া', { eyes: 'dots', mouth: 'smile', arms: 'hold', prop: '📚', place: 'front', word: 'পড়তে বসো', wordColor: C.blue, motion: 'nod' }],
    ['eat', '🍛', 'eat bhat ভাত kheyecho', { eyes: 'stars', mouth: 'smile', arms: 'hold', prop: '🍛', place: 'front', word: 'খেয়েছ?', wordColor: C.orange, motion: 'nod' }],
    ['rain', '☔', 'rain brishti বৃষ্টি', { eyes: 'happy', mouth: 'smile', arms: 'hold', prop: '☔', place: 'top', word: 'বৃষ্টিইই', wordColor: C.blue, motion: 'swing' }],
    ['angry', '😠', 'angry rag রাগ', { eyes: 'angry', mouth: 'smile', arms: 'hips', word: 'কথা নাই', wordColor: C.red, motion: 'shake' }],
    ['run', '🏃', 'coming aschi আসছি', { eyes: 'tight', mouth: 'smile', arms: 'cheer', lean: 12, word: 'আসছি!', wordColor: C.green, motion: 'shake' }],
    ['photo', '📸', 'photo chobi ছবি', { eyes: 'wink', mouth: 'smile', arms: 'hold', prop: '📸', place: 'front', word: 'ছবি দাও', wordColor: C.violet, motion: 'pop' }],
    ['sleepy', '😴', 'sleep ghum ঘুম', { eyes: 'closed', mouth: 'smile', arms: 'down', prop: '💤', place: 'back', word: 'ঘুমু ঘুমু', wordColor: C.violet, motion: 'breathe' }],
  ]),
  pack('bagha', 'Bagha', 'বাঘা', [
    ['roar', '🐯', 'roar halum হালুম tiger bagh বাঘ', { eyes: 'angry', mouth: 'laugh', arms: 'cheer', word: 'হালুম!', wordColor: C.orange, motion: 'shake' }],
    ['win', '🏆', 'win jitechi জিতেছি', { eyes: 'happy', mouth: 'laugh', arms: 'hold', prop: '🏆', place: 'front', word: 'জিতে গেছি!', wordColor: C.green, motion: 'pop' }],
    ['cricket', '🏏', 'cricket chokka ছক্কা six', { eyes: 'tight', mouth: 'laugh', arms: 'point', prop: '🏏', place: 'side', word: 'ছক্কা!', wordColor: C.red, motion: 'pop' }],
    ['goal', '⚽', 'goal football গোল', { eyes: 'stars', mouth: 'laugh', arms: 'cheer', prop: '⚽', place: 'side', word: 'গোওওল!', wordColor: C.blue, motion: 'pop' }],
    ['bangladesh', '🇧🇩', 'bangladesh বাংলাদেশ', { eyes: 'happy', mouth: 'cat', arms: 'point', prop: '🇧🇩', place: 'side', word: 'বাংলাদেশ', wordColor: '#0B7A55', motion: 'wave' }],
    ['eid', '🌙', 'eid mubarak ঈদ মোবারক', { eyes: 'closed', mouth: 'smile', arms: 'hug', prop: '🌙', place: 'back', around: '✨', word: 'ঈদ মোবারক', wordColor: C.green, motion: 'float' }],
    ['boishakh', '🎊', 'noboborsho boishakh শুভ নববর্ষ', { eyes: 'happy', mouth: 'laugh', arms: 'cheer', around: '🎊', word: 'শুভ নববর্ষ', wordColor: C.red, motion: 'laugh' }],
    ['fire', '🔥', 'fire osthir অস্থির', { eyes: 'side', mouth: 'cat', arms: 'hips', prop: '🔥', place: 'back', word: 'অস্থির', wordColor: C.red, motion: 'swing' }],
    ['ride', '🛺', 'coming rickshaw jam জ্যাম', { eyes: 'closed', mouth: 'flat', arms: 'down', prop: '🛺', place: 'side', word: 'জ্যামে আছি', wordColor: C.brown, motion: 'swing' }],
    ['money', '💰', 'money taka টাকা treat', { eyes: 'stars', mouth: 'tongue', arms: 'hold', prop: '💰', place: 'front', word: 'ট্রিট দাও', wordColor: C.green, motion: 'pop' }],
    ['best', '💯', 'best shera সেরা', { eyes: 'wink', mouth: 'laugh', arms: 'point', prop: '💯', place: 'back', word: 'সেরা!', wordColor: C.red, motion: 'pop' }],
    ['secret', '🤫', 'secret chup চুপ', { eyes: 'side', mouth: 'cat', arms: 'think', word: 'কাউকে বলো না', wordColor: C.violet, motion: 'nod' }],
  ]),
];
