/**
 * চিঠি templates: complete letter designs (paper + decoration + ink + layout), drawn as vector art.
 * The same file is copied to Hopenity, HopeChat and the backend's envelope generator, so a template
 * looks the same everywhere. Pure TypeScript, no imports: `decorSvg` returns an SVG string for a sheet
 * of W×H (web: inline <svg>; React Native: <SvgXml>).
 *
 * All artwork here is original, drawn from simple shapes (petals, leaves, paisley, stripes, stamps).
 * A template's key is also its row in chithi_themes (kind 'paper'); the row holds the base paper image.
 */

export type TemplateCategory = 'love' | 'friends' | 'family' | 'festive' | 'vintage' | 'desi' | 'hobby' | 'feelings';

export const TEMPLATE_CATEGORIES: Array<{ key: TemplateCategory | 'all'; bn: string; en: string }> = [
  { key: 'all', bn: 'সব নকশা', en: 'All' },
  { key: 'love', bn: 'ভালোবাসার চিঠি', en: 'Love' },
  { key: 'friends', bn: 'বন্ধুত্বের চিঠি', en: 'Friends' },
  { key: 'family', bn: 'পরিবারের চিঠি', en: 'Family' },
  { key: 'festive', bn: 'উৎসব', en: 'Festive' },
  { key: 'vintage', bn: 'পুরোনো দিনের স্মৃতি', en: 'Vintage' },
  { key: 'desi', bn: 'দেশীয়', en: 'Bangladeshi' },
  { key: 'hobby', bn: 'শখ', en: 'Hobbies' },
  { key: 'feelings', bn: 'মনের অনুভূতি', en: 'Feelings' },
];

export type TemplateMeta = {
  key: string;
  nameBn: string;
  nameEn: string;
  /** The gallery card's sample writing, in English. */
  sampleEn: string;
  categories: TemplateCategory[];
  decor: string;
  /** Room the writing leaves for the decoration, as fractions of the sheet width. */
  inset: { top: number; right: number; bottom: number; left: number };
  /** Shown on the card in the gallery. */
  sample: string;
  /** Same as its chithi_themes row (so it draws before the list arrives): base paper, colour, ink, matching envelope. */
  paper: string;
  paperColor: string;
  ink: string;
  cutout?: boolean;
  cover: string;
  /** 'centered': the greeting is a centred title and the sign-off a centred closing line. */
  layout?: 'letter' | 'centered';
  /** Shows the date at the top right, like a dated letter. */
  dateline?: boolean;
  /** The writing style it starts with (the sender can still change it). */
  font?: 'hand' | 'round' | 'print';
};

const I = (top = 0, right = 0, bottom = 0, left = 0) => ({ top, right, bottom, left });

export const PAPER_TEMPLATES: TemplateMeta[] = [
  { key: 'tpl-sada', nameBn: 'চিঠির কাগজ', nameEn: 'Letter paper', sampleEn: 'It has been so long since I wrote a letter. I miss you today…', categories: ['love', 'friends', 'family', 'vintage'], decor: 'plain', inset: I(0.02, 0, 0, 0), sample: 'অনেক দিন পর তোমাকে চিঠি লিখছি। আজ তোমার কথা খুব মনে পড়ছে…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#1F2430', cover: 'env-kraft-sutli' },
  { key: 'tpl-rul-pad', nameBn: 'রেখাযুক্ত কাগজ', nameEn: 'Ruled letter pad', sampleEn: 'I hope you are well. I am doing fine here…', categories: ['love', 'friends', 'family', 'vintage'], decor: 'ruled-pad', inset: I(0.08, 0, 0, 0), sample: 'আশা করি ভালো আছো। আমিও ভালো আছি…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#1C2E5C', cover: 'env-airmail' },
  { key: 'tpl-khata', nameBn: 'খাতার পাতা', nameEn: 'Notebook page', sampleEn: 'On your birthday, all the things I never said…', categories: ['friends', 'love', 'family'], decor: 'notebook', inset: I(0.02, 0, 0, 0.06), sample: 'তোমার জন্মদিনে কিছু না-বলা কথা জানাতে চাই…', paper: 'p-ivory-clean', paperColor: '#FBF6EA', ink: '#2B2118', cover: 'env-airmail', dateline: true },
  { key: 'tpl-airmail', nameBn: 'আকাশপথে পাঠানো চিঠি', nameEn: 'Air mail', sampleEn: 'All my love from far away…', categories: ['vintage', 'friends', 'family'], decor: 'airmail', inset: I(0.17, 0.06, 0.05, 0.06), sample: 'দূর থেকে রইল অনেক ভালোবাসা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#1C3F72', cover: 'env-airmail' },
  { key: 'tpl-purono', nameBn: 'পুরনো চিঠি', nameEn: 'Old letter', sampleEn: 'After so many years, I am writing again…', categories: ['vintage', 'family'], decor: 'postmark', inset: I(0.08, 0.05, 0, 0), sample: 'অনেক বছর পর আবার লিখছি…', paper: 'p-tea-aged', paperColor: '#E6D2AC', ink: '#3E2A16', cutout: true, cover: 'env-kraft-sutli' },
  { key: 'tpl-antique', nameBn: 'প্রাচীন নকশার কাগজ', nameEn: 'Antique page', sampleEn: 'So many days have passed, yet I remember it all…', categories: ['vintage'], decor: 'antique-ruled', inset: I(0.06, 0.02, 0, 0.02), sample: 'কত দিন হয়ে গেল, তবু সব মনে আছে…', paper: 'p-parchment-aged', paperColor: '#E8D2A8', ink: '#3E2A16', cutout: true, cover: 'env-kraft-sutli' },
  { key: 'tpl-my-love', nameBn: 'পুরনো চিঠির উপর', nameEn: 'Over an old letter', sampleEn: 'How does one person become so much of a life…', categories: ['love', 'vintage'], decor: 'layered-script', inset: I(0.12, 0.12, 0.2, 0.12), sample: 'একজন মানুষ কীভাবে জীবনের এতটা হয়ে যায়…', paper: 'p-parchment-clean', paperColor: '#EFDDB8', ink: '#2B2118', cover: 'env-script', layout: 'centered' },
  { key: 'tpl-kobita', nameBn: 'কবিতার কাগজ', nameEn: 'Poem page', sampleEn: 'You are my everyday poem…', categories: ['love', 'vintage'], decor: 'poem', inset: I(0.08, 0.02, 0.08, 0.02), sample: 'তুমি আমার প্রতিদিনের কবিতা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#2B2B2B', cover: 'env-mehendi' },
  { key: 'tpl-sketch-phul', nameBn: 'ফুলের নকশা', nameEn: 'Ink flowers', sampleEn: 'I hope this letter finds you happy and well…', categories: ['love', 'friends'], decor: 'sketch-floral', inset: I(0.2, 0.04, 0.12, 0.04), sample: 'আশা করি চিঠিটা তোমাকে ভালো অবস্থায় পাবে…', paper: 'p-ivory-laid', paperColor: '#F4EFE3', ink: '#2B2B2B', cover: 'env-sketch', font: 'print' },
  { key: 'tpl-phul-lata', nameBn: 'ফুল ও লতার নকশা', nameEn: 'Flower vine', sampleEn: 'Writing to you after such a long time…', categories: ['love', 'family'], decor: 'vine-margin', inset: I(0, 0, 0, 0.14), sample: 'তোমাকে অনেক দিন পর লিখছি…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3B2A1A', cover: 'env-phul-lata' },
  { key: 'tpl-shukno-phul', nameBn: 'শুকনো ফুল', nameEn: 'Pressed flower', sampleEn: 'I kept this flower for you…', categories: ['love'], decor: 'pressed-flower', inset: I(0.06, 0.1, 0, 0), sample: 'এই ফুলটা তোমার জন্য রেখেছিলাম…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#22306E', cover: 'env-shukno-phul' },
  { key: 'tpl-diary', nameBn: 'ডায়েরির পাতা', nameEn: 'Diary page', sampleEn: 'I thought about you all day today…', categories: ['friends'], decor: 'diary', inset: I(0, 0, 0, 0.13), sample: 'আজ সারাদিন তোর কথা ভাবলাম…', paper: 'p-ivory-clean', paperColor: '#FBF8F0', ink: '#1C2E5C', cover: 'env-airmail' },
  { key: 'tpl-mehendi', nameBn: 'মেহেদির নকশা', nameEn: 'Mehendi', sampleEn: 'Stay as colourful as mehendi on the hands…', categories: ['love', 'festive'], decor: 'paisley', inset: I(0.08, 0, 0.06, 0.04), sample: 'হাতের মেহেদির মতো রঙিন থেকো…', paper: 'p-parchment-clean', paperColor: '#EFDDB8', ink: '#5A2A12', cover: 'env-mehendi' },
  { key: 'tpl-nakshi', nameBn: 'নকশিকাঁথার নকশা', nameEn: 'Nakshi kantha', sampleEn: 'Like love stitched with needle and thread…', categories: ['desi', 'family', 'love'], decor: 'nakshi', inset: I(0.16, 0.06, 0.12, 0.06), sample: 'সুঁই-সুতোয় বোনা মায়ার মতো…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#3A1F1A', cover: 'env-nakshi' },
  { key: 'tpl-rickshaw', nameBn: 'রিকশা আর্ট', nameEn: 'Rickshaw art', sampleEn: 'The city is colourful because of you…', categories: ['desi', 'friends'], decor: 'rickshaw', inset: I(0.2, 0.06, 0.18, 0.06), sample: 'তুই আছিস বলেই শহরটা রঙিন…', paper: 'p-ivory-clean', paperColor: '#FBF6EA', ink: '#1A1A1A', cover: 'env-rickshaw' },
  { key: 'tpl-alpona', nameBn: 'আলপনার নকশা', nameEn: 'Alpona', sampleEn: 'Shubho Noboborsho! Have a wonderful new year…', categories: ['desi', 'festive'], decor: 'alpona', inset: I(0.3, 0, 0.12, 0), sample: 'শুভ নববর্ষ! নতুন বছর ভালো কাটুক…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#5A1E12', cover: 'env-alpona' },
  { key: 'tpl-coffee', nameBn: 'এক কাপ কফি', nameEn: 'A cup of coffee', sampleEn: 'Let us have a cup of coffee someday…', categories: ['hobby', 'friends', 'love'], decor: 'coffee', inset: I(0.08, 0.02, 0.22, 0), sample: 'চলো একদিন এক কাপ কফি খাই…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3B2A1A', cover: 'env-kraft-sutli' },
  { key: 'tpl-sorry', nameBn: 'দুঃখিত', nameEn: 'Sorry', sampleEn: 'I am truly sorry, please don’t stay angry…', categories: ['feelings', 'love', 'friends'], decor: 'sorry', inset: I(0.16, 0, 0.2, 0), sample: 'আমি সত্যিই দুঃখিত, রাগ করে থেকো না…', paper: 'p-sky-clean', paperColor: '#E2ECF6', ink: '#24344F', cover: 'env-raat', layout: 'centered' },
  { key: 'tpl-eid', nameBn: 'ঈদ মোবারক', nameEn: 'Eid Mubarak', sampleEn: 'Warmest Eid wishes to you…', categories: ['festive', 'family'], decor: 'eid', inset: I(0.1, 0.05, 0.05, 0.05), sample: 'ঈদের অনেক অনেক শুভেচ্ছা…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#14532D', cover: 'env-eid' },
  { key: 'tpl-jonmodin', nameBn: 'জন্মদিন', nameEn: 'Birthday', sampleEn: 'Happy birthday! May you grow up so well…', categories: ['festive', 'friends', 'family'], decor: 'confetti', inset: I(0.12, 0, 0.06, 0), sample: 'শুভ জন্মদিন! অনেক বড় হও…', paper: 'p-blush-clean', paperColor: '#F8E1E4', ink: '#7A1F4C', cover: 'env-jonmodin' },
  { key: 'tpl-borsha', nameBn: 'বর্ষা', nameEn: 'Monsoon', sampleEn: 'It is raining hard today, and I miss you…', categories: ['love', 'friends'], decor: 'rain', inset: I(0.1, 0, 0, 0), sample: 'আজ খুব বৃষ্টি, তোমার কথা মনে পড়ছে…', paper: 'p-sky-clean', paperColor: '#E2ECF6', ink: '#1C3F72', cover: 'env-airmail' },
  { key: 'tpl-lace', nameBn: 'লেসের পাড়', nameEn: 'Lace edge', sampleEn: 'For someone dear to me…', categories: ['love'], decor: 'lace', inset: I(0.06, 0, 0.06, 0), sample: 'প্রিয় মানুষটার জন্য…', paper: 'p-blush-clean', paperColor: '#F8E1E4', ink: '#6B2340', cover: 'env-jonmodin' },
  { key: 'tpl-washi', nameBn: 'টেপ আর হৃদয়', nameEn: 'Tape and hearts', sampleEn: 'You are my closest friend…', categories: ['friends', 'love'], decor: 'washi', inset: I(0.05, 0, 0.06, 0), sample: 'তুই আমার সবচেয়ে কাছের…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#2B2B2B', cover: 'env-kraft-sutli' },
  { key: 'tpl-ma', nameBn: 'মায়ের জন্য', nameEn: 'For mother', sampleEn: 'Ma, I miss you so much…', categories: ['family'], decor: 'twig', inset: I(0.1, 0.08, 0, 0), sample: 'মা, তোমাকে খুব মনে পড়ে…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3E2A16', cover: 'env-phul-lata' },
  { key: 'tpl-raat', nameBn: 'তারার রাত', nameEn: 'Starry night', sampleEn: 'The moon tonight is as lovely as you…', categories: ['love'], decor: 'stars', inset: I(0.08, 0, 0.04, 0), sample: 'চাঁদটা আজ তোমার মতো সুন্দর…', paper: 'p-navy-clean', paperColor: '#1E2A4A', ink: '#F6E7C8', cover: 'env-raat' },
  { key: 'tpl-islami', nameBn: 'জুম্মা মোবারক', nameEn: 'Jummah Mubarak', sampleEn: 'May Allah keep you well…', categories: ['festive', 'family'], decor: 'islamic', inset: I(0.3, 0.02, 0.12, 0.02), sample: 'আল্লাহ তোমাকে ভালো রাখুক…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#12403D', cover: 'env-islamic', layout: 'centered' },
  { key: 'tpl-gaan', nameBn: 'গানের খাতা', nameEn: 'Song book', sampleEn: 'That song of yours still rings in my ears…', categories: ['hobby', 'love'], decor: 'music', inset: I(0.16, 0, 0.16, 0), sample: 'তোমার গানটা এখনো কানে বাজে…', paper: 'p-ivory-clean', paperColor: '#F6EFDE', ink: '#2B2B3A', cover: 'env-raat' },
  { key: 'tpl-boi', nameBn: 'বইপোকা', nameEn: 'Bookworm', sampleEn: 'The new book I read reminded me of you…', categories: ['hobby', 'friends'], decor: 'books', inset: I(0.04, 0.1, 0.22, 0), sample: 'নতুন যে বইটা পড়লাম, তোর কথা মনে পড়ল…', paper: 'p-cream-clean', paperColor: '#F8EFDD', ink: '#2F2A24', cover: 'env-kraft-sutli' },
  { key: 'tpl-bhromon', nameBn: 'ভ্রমণ', nameEn: 'Travel', sampleEn: 'Not going on the next trip without you…', categories: ['hobby', 'friends'], decor: 'travel', inset: I(0.18, 0, 0.18, 0), sample: 'পরের ট্যুরে তোকে ছাড়া যাব না…', paper: 'p-sky-clean', paperColor: '#E2ECF6', ink: '#1F3A52', cover: 'env-airmail' },
  { key: 'tpl-cricket', nameBn: 'ক্রিকেট', nameEn: 'Cricket', sampleEn: 'We are watching tomorrow’s match together…', categories: ['hobby', 'friends'], decor: 'cricket', inset: I(0.04, 0, 0.24, 0), sample: 'কালকের ম্যাচটা একসাথে দেখব…', paper: 'p-mint-clean', paperColor: '#E5F2E6', ink: '#1F3A1F', cover: 'env-airmail' },
  { key: 'tpl-biral', nameBn: 'বিড়ালের নকশা', nameEn: 'Cat', sampleEn: 'Meow! I miss you so much…', categories: ['hobby', 'friends', 'love'], decor: 'cat', inset: I(0.06, 0.12, 0.2, 0), sample: 'মিউ! তোমাকে খুব মিস করছি…', paper: 'p-peach-clean', paperColor: '#F8E3D2', ink: '#3A2A22', cover: 'env-jonmodin' },
  { key: 'tpl-shishu', nameBn: 'শিশুদের আঁকা', nameEn: 'Kids drawing', sampleEn: 'Baba, I love you so much…', categories: ['family', 'hobby'], decor: 'crayon', inset: I(0.2, 0.04, 0.22, 0.04), sample: 'বাবা, তোমাকে অনেক ভালোবাসি…', paper: 'p-ivory-clean', paperColor: '#FBF6EA', ink: '#1E3A8A', cover: 'env-jonmodin', font: 'round' },
  { key: 'tpl-dhonnobad', nameBn: 'কৃতজ্ঞতা', nameEn: 'Thank you', sampleEn: 'Life has become so much easier because of you…', categories: ['feelings', 'family', 'friends'], decor: 'sunflower', inset: I(0.04, 0, 0.24, 0), sample: 'তোমার জন্য জীবনটা অনেক সহজ হয়েছে…', paper: 'p-butter-clean', paperColor: '#FBF1D2', ink: '#3B2A1A', cover: 'env-phul-lata' },
];

export const COVER_TEMPLATES: Array<{ key: string; nameBn: string; nameEn: string; decor: string; base: string }> = [
  { key: 'env-phul-lata', nameBn: 'ফুল-লতার নকশার খাম', nameEn: 'Flower vine envelope', decor: 'env-vine', base: '#F4EBDC' },
  { key: 'env-airmail', nameBn: 'আকাশপথে পাঠানোর খাম', nameEn: 'Air mail envelope', decor: 'env-airmail', base: '#FBF8F1' },
  { key: 'env-shukno-phul', nameBn: 'শুকনো ফুলের নকশার খাম', nameEn: 'Pressed flower envelope', decor: 'env-pressed', base: '#F8EDC8' },
  { key: 'env-mehendi', nameBn: 'মেহেদির নকশার খাম', nameEn: 'Mehendi envelope', decor: 'env-paisley', base: '#7A2E22' },
  { key: 'env-kraft-sutli', nameBn: 'সুতলি দিয়ে বাঁধা খাম', nameEn: 'Twine-tied envelope', decor: 'env-twine', base: '#C9A577' },
  { key: 'env-eid', nameBn: 'ঈদের শুভেচ্ছার খাম', nameEn: 'Eid envelope', decor: 'env-eid', base: '#1F4D3A' },
  { key: 'env-jonmodin', nameBn: 'জন্মদিনের শুভেচ্ছার খাম', nameEn: 'Birthday envelope', decor: 'env-confetti', base: '#FCE4EC' },
  { key: 'env-raat', nameBn: 'তারার রাতের খাম', nameEn: 'Starry night envelope', decor: 'env-stars', base: '#1E2A4A' },
  { key: 'env-script', nameBn: 'পুরনো লেখার খাম', nameEn: 'Old script envelope', decor: 'env-script', base: '#EFE3CC' },
  { key: 'env-sketch', nameBn: 'কালির ফুলের খাম', nameEn: 'Ink flower envelope', decor: 'env-sketch', base: '#F6F2E8' },
  { key: 'env-nakshi', nameBn: 'নকশি কাঁথার খাম', nameEn: 'Nakshi kantha envelope', decor: 'env-nakshi', base: '#F3E6CF' },
  { key: 'env-alpona', nameBn: 'আলপনার খাম', nameEn: 'Alpona envelope', decor: 'env-alpona', base: '#B5462B' },
  { key: 'env-rickshaw', nameBn: 'রিকশা আর্টের খাম', nameEn: 'Rickshaw art envelope', decor: 'env-rickshaw', base: '#FFF6E0' },
  { key: 'env-islamic', nameBn: 'জুম্মার খাম', nameEn: 'Jummah envelope', decor: 'env-islamic', base: '#1F4D4A' },
];

const BN_DIGITS = '০১২৩৪৫৬৭৮৯';
const BN_MONTHS = ['জানুয়ারি', 'ফেব্রুয়ারি', 'মার্চ', 'এপ্রিল', 'মে', 'জুন', 'জুলাই', 'আগস্ট', 'সেপ্টেম্বর', 'অক্টোবর', 'নভেম্বর', 'ডিসেম্বর'];
/** A letter's date line in Bangla: "১ ডিসেম্বর ২০২৬". */
export function bnDate(d: Date = new Date()): string {
  const n = (x: number) => String(x).replace(/[0-9]/g, (c) => BN_DIGITS[Number(c)]);
  return `${n(d.getDate())} ${BN_MONTHS[d.getMonth()]} ${n(d.getFullYear())}`;
}

const EN_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** A letter's date line in its language: "১ ডিসেম্বর ২০২৬" or "1 December 2026". */
export function letterDate(lang: 'bn' | 'en', d: Date = new Date()): string {
  return lang === 'en' ? `${d.getDate()} ${EN_MONTHS[d.getMonth()]} ${d.getFullYear()}` : bnDate(d);
}

/** Where the shared paper and envelope images live. */
export const CHITHI_ASSET_BASE = 'https://hopenity.com/chithi-paper/';
/**
 * Bumped when images change: a URL fetched before its file existed can stay cached as the site's HTML page
 * at the CDN, so links carry this version.
 */
export const CHITHI_ASSET_VERSION = '?v=2';
/** Full URL of a shared paper / envelope image by its file name (no extension). */
export const chithiAsset = (name: string, base: string = CHITHI_ASSET_BASE) => `${base}${name}.webp${CHITHI_ASSET_VERSION}`;

export const templateMeta = (key: string | null | undefined): TemplateMeta | null =>
  (key && PAPER_TEMPLATES.find((t) => t.key === key)) || null;

// ── drawing helpers ─────────────────────────────────────────────────────────

const f = (n: number) => Math.round(n * 10) / 10;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** A pointed petal from the centre out to length `len` along angle `a` (degrees). */
function petal(cx: number, cy: number, len: number, wid: number, a: number) {
  const r = (a * Math.PI) / 180;
  const tx = cx + Math.cos(r) * len;
  const ty = cy + Math.sin(r) * len;
  const nx = -Math.sin(r) * wid;
  const ny = Math.cos(r) * wid;
  const mx = cx + Math.cos(r) * len * 0.5;
  const my = cy + Math.sin(r) * len * 0.5;
  return `M${f(cx)},${f(cy)} Q${f(mx + nx)},${f(my + ny)} ${f(tx)},${f(ty)} Q${f(mx - nx)},${f(my - ny)} ${f(cx)},${f(cy)}Z`;
}

/** A five-petal star flower in line art, with veins: the brown hand-drawn kind. */
function starFlower(cx: number, cy: number, r: number, rot: number, stroke: string, fill: string, sw = 1.2) {
  let out = '';
  for (let i = 0; i < 5; i++) {
    const a = rot + i * 72;
    out += `<path d="${petal(cx, cy, r, r * 0.32, a)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
    const rr = (a * Math.PI) / 180;
    for (const k of [-0.12, 0, 0.12]) {
      const ex = cx + Math.cos(rr + k) * r * 0.72;
      const ey = cy + Math.sin(rr + k) * r * 0.72;
      out += `<path d="M${f(cx)},${f(cy)} L${f(ex)},${f(ey)}" stroke="${stroke}" stroke-width="${sw * 0.5}" opacity="0.7"/>`;
    }
  }
  out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.1)}" fill="${stroke}"/>`;
  return out;
}

/** An almond leaf with a midrib. */
function leaf(x: number, y: number, len: number, a: number, stroke: string, fill: string, sw = 1) {
  return `<path d="${petal(x, y, len, len * 0.28, a)}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>` +
    `<path d="M${f(x)},${f(y)} L${f(x + Math.cos((a * Math.PI) / 180) * len * 0.85)},${f(y + Math.sin((a * Math.PI) / 180) * len * 0.85)}" stroke="${stroke}" stroke-width="${sw * 0.6}"/>`;
}

/** A small curl (tendril) ending in a spiral. */
function curl(x: number, y: number, s: number, dir: 1 | -1, stroke: string, sw = 1) {
  return `<path d="M${f(x)},${f(y)} c${f(dir * s * 0.6)},${f(-s * 0.2)} ${f(dir * s)},${f(-s * 0.9)} ${f(dir * s * 0.5)},${f(-s * 1.1)} c${f(-dir * s * 0.35)},${f(-s * 0.1)} ${f(-dir * s * 0.4)},${f(s * 0.35)} ${f(-dir * s * 0.1)},${f(s * 0.4)}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round"/>`;
}

/** A paisley (buta) with inner outline and dots, centred at (x,y), size s, rotated. */
function paisley(x: number, y: number, s: number, rot: number, c: string) {
  const outer = 'M0,26 C-17,26 -24,8 -17,-6 C-10,-21 9,-28 15,-17 C19,-9 13,-3 8,-7 C4,-10 6,-15 10,-14';
  const inner = 'M0,17 C-10,17 -15,6 -10,-3 C-6,-12 5,-16 9,-10';
  let dots = '';
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const ang = Math.PI * (0.6 + t * 1.35);
    dots += `<circle cx="${f(Math.cos(ang) * 21)}" cy="${f(4 + Math.sin(ang) * 21)}" r="1.1" fill="${c}"/>`;
  }
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${rot}) scale(${f(s / 30)})">` +
    `<path d="${outer}" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>` +
    `<path d="${inner}" fill="none" stroke="${c}" stroke-width="1.1"/>` +
    `<circle cx="-4" cy="6" r="3" fill="none" stroke="${c}" stroke-width="1"/><circle cx="-4" cy="6" r="1" fill="${c}"/>${dots}</g>`;
}

/** A postage stamp with perforated edges, a boat drawn on it, and a round postmark beside it. */
function stampAndPostmark(x: number, y: number, w: number, id: string, withMark = true) {
  const h = w * 1.22;
  const r = Math.max(2, w * 0.045);
  let holes = '';
  const nx = Math.round(w / (r * 3));
  const ny = Math.round(h / (r * 3));
  for (let i = 0; i <= nx; i++) holes += `<circle cx="${f((i * w) / nx)}" cy="0" r="${f(r)}"/><circle cx="${f((i * w) / nx)}" cy="${f(h)}" r="${f(r)}"/>`;
  for (let i = 0; i <= ny; i++) holes += `<circle cx="0" cy="${f((i * h) / ny)}" r="${f(r)}"/><circle cx="${f(w)}" cy="${f((i * h) / ny)}" r="${f(r)}"/>`;
  const p = w * 0.12;
  const iw = w - p * 2;
  const ih = h - p * 2;
  // A country boat on the river: hull, mast, sail, waves.
  const boat =
    `<path d="M${f(p + iw * 0.18)},${f(p + ih * 0.62)} Q${f(p + iw * 0.5)},${f(p + ih * 0.8)} ${f(p + iw * 0.84)},${f(p + ih * 0.6)}" fill="none" stroke="#7A3B1E" stroke-width="${f(w * 0.025)}" stroke-linecap="round"/>` +
    `<path d="M${f(p + iw * 0.5)},${f(p + ih * 0.66)} L${f(p + iw * 0.5)},${f(p + ih * 0.2)}" stroke="#7A3B1E" stroke-width="${f(w * 0.018)}"/>` +
    `<path d="M${f(p + iw * 0.52)},${f(p + ih * 0.22)} Q${f(p + iw * 0.78)},${f(p + ih * 0.38)} ${f(p + iw * 0.54)},${f(p + ih * 0.56)} Z" fill="#C8553D" opacity="0.85"/>` +
    `<path d="M${f(p + iw * 0.06)},${f(p + ih * 0.78)} q${f(iw * 0.11)},${f(-ih * 0.05)} ${f(iw * 0.22)},0 t${f(iw * 0.22)},0 t${f(iw * 0.22)},0 t${f(iw * 0.22)},0" fill="none" stroke="#2F6690" stroke-width="${f(w * 0.015)}"/>` +
    `<circle cx="${f(p + iw * 0.2)}" cy="${f(p + ih * 0.2)}" r="${f(iw * 0.09)}" fill="#E9A23B" opacity="0.85"/>`;
  const stamp =
    `<g transform="translate(${f(x)},${f(y)}) rotate(4 ${f(w / 2)} ${f(h / 2)})">` +
    `<defs><mask id="${id}m"><rect x="-1" y="-1" width="${f(w + 2)}" height="${f(h + 2)}" fill="#fff"/><g fill="#000">${holes}</g></mask></defs>` +
    `<rect width="${f(w)}" height="${f(h)}" fill="#FFFDF7" mask="url(#${id}m)"/>` +
    `<rect x="${f(p)}" y="${f(p)}" width="${f(iw)}" height="${f(ih)}" fill="#F3E3C3"/>${boat}` +
    `<text x="${f(p + iw * 0.06)}" y="${f(p + ih * 0.97)}" font-size="${f(w * 0.1)}" font-family="Georgia, serif" fill="#7A3B1E">BANGLADESH</text>` +
    `<text x="${f(p + iw * 0.94)}" y="${f(p + ih * 0.14)}" text-anchor="end" font-size="${f(w * 0.14)}" font-family="Georgia, serif" font-weight="bold" fill="#7A3B1E">10</text></g>`;
  if (!withMark) return stamp;
  const cx = x - w * 0.05;
  const cy = y + h * 0.72;
  const R = w * 0.42;
  let waves = '';
  for (let i = 0; i < 4; i++) {
    const yy = cy - R * 0.45 + i * R * 0.3;
    waves += `<path d="M${f(cx - R * 2.4)},${f(yy)} q${f(R * 0.25)},${f(-R * 0.12)} ${f(R * 0.5)},0 t${f(R * 0.5)},0 t${f(R * 0.5)},0 t${f(R * 0.5)},0" fill="none" stroke="#3B3B5C" stroke-width="1.2"/>`;
  }
  const mark =
    `<g opacity="0.55">${waves}<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="#3B3B5C" stroke-width="1.6"/>` +
    `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.72)}" fill="none" stroke="#3B3B5C" stroke-width="0.9"/>` +
    `<text x="${f(cx)}" y="${f(cy - R * 0.08)}" text-anchor="middle" font-size="${f(R * 0.34)}" font-family="Georgia, serif" fill="#3B3B5C">DHAKA</text>` +
    `<text x="${f(cx)}" y="${f(cy + R * 0.34)}" text-anchor="middle" font-size="${f(R * 0.26)}" font-family="Georgia, serif" fill="#3B3B5C">HOPENITY</text></g>`;
  return stamp + mark;
}

/** Red-and-blue diagonal airmail stripes around the edge. */
function airmailBorder(W: number, H: number, b: number, id: string) {
  return `<defs><pattern id="${id}" width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<rect width="11" height="34" fill="#C8243B"/><rect x="17" width="11" height="34" fill="#1F4E99"/></pattern></defs>` +
    `<path fill-rule="evenodd" fill="url(#${id})" d="M0,0 H${W} V${H} H0 Z M${b},${b} V${H - b} H${W - b} V${b} Z"/>`;
}

// ── paper decorations ───────────────────────────────────────────────────────

function decorBody(decor: string, W: number, H: number): string {
  const brown = '#8A5A35';
  switch (decor) {
    case 'vine-margin': {
      const x0 = W * 0.065;
      let path = `M${f(x0)},${f(H * 0.03)}`;
      const n = 10;
      for (let i = 1; i <= n; i++) {
        const y = H * 0.03 + (H * 0.94 * i) / n;
        const x = x0 + (i % 2 ? W * 0.025 : -W * 0.02);
        path += ` S${f(x)},${f(y - (H * 0.94) / n / 2)} ${f(x0)},${f(y)}`;
      }
      let out = `<path d="${path}" fill="none" stroke="${brown}" stroke-width="1.3" stroke-linecap="round"/>`;
      const fr = W * 0.042;
      for (let i = 0; i < 6; i++) {
        const y = H * (0.09 + i * 0.165);
        const side = i % 2 ? 1 : -1;
        out += leaf(x0, y - H * 0.03, W * 0.04, side > 0 ? -35 : 215, brown, '#EAD9BF');
        out += leaf(x0, y + H * 0.045, W * 0.035, side > 0 ? 30 : 150, brown, '#EAD9BF');
        out += curl(x0 + side * W * 0.01, y + H * 0.07, W * 0.03, side > 0 ? 1 : -1, brown);
        out += starFlower(x0 + side * W * 0.022, y, fr * (i % 3 === 1 ? 0.8 : 1), i * 17, brown, '#F2E3CC');
      }
      return out;
    }
    case 'airmail': {
      const b = Math.round(W * 0.026);
      return airmailBorder(W, H, b, 'am') + stampAndPostmark(W - b - W * 0.2, b + W * 0.05, W * 0.15, 'st') +
        `<g transform="translate(${f(b + W * 0.05)},${f(b + W * 0.05)})"><rect width="${f(W * 0.24)}" height="${f(W * 0.075)}" fill="none" stroke="#1F4E99" stroke-width="1.3" rx="2"/>` +
        `<text x="${f(W * 0.12)}" y="${f(W * 0.05)}" text-anchor="middle" font-size="${f(W * 0.03)}" font-family="Georgia, serif" font-weight="bold" fill="#1F4E99" letter-spacing="1">BY AIR MAIL</text></g>`;
    }
    case 'pressed-flower': {
      const cx = W * 0.8;
      const cy = W * 0.15;
      const r = W * 0.11;
      let petals = '';
      for (let i = 0; i < 5; i++) {
        const a = i * 72 - 90 + 8;
        const rr = (a * Math.PI) / 180;
        const px = cx + Math.cos(rr) * r * 0.62;
        const py = cy + Math.sin(rr) * r * 0.62;
        petals += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="${f(r * 0.62)}" ry="${f(r * 0.44)}" transform="rotate(${f(a)} ${f(px)} ${f(py)})" fill="url(#pf)" stroke="#4D6FA8" stroke-width="0.6" opacity="0.9"/>`;
      }
      const stem = `<path d="M${f(cx - r * 0.3)},${f(cy + r * 0.6)} Q${f(cx - r * 1.2)},${f(cy + r * 2.2)} ${f(cx - r * 2.4)},${f(cy + r * 2.9)}" fill="none" stroke="#6B8E5A" stroke-width="1.4"/>`;
      return `<defs><radialGradient id="pf" cx="50%" cy="50%" r="60%"><stop offset="0" stop-color="#E8EEF8"/><stop offset="0.55" stop-color="#8FB0DE"/><stop offset="1" stop-color="#4F78B8"/></radialGradient></defs>` +
        stem + leaf(cx - r * 1.3, cy + r * 2.0, r * 0.9, 200, '#6B8E5A', '#B9CDA2') + leaf(cx - r * 1.9, cy + r * 2.55, r * 0.7, 120, '#6B8E5A', '#B9CDA2') +
        petals + `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.2)}" fill="#E9A23B"/>` +
        `<circle cx="${f(cx - r * 0.07)}" cy="${f(cy - r * 0.05)}" r="${f(r * 0.06)}" fill="#C4561E"/><circle cx="${f(cx + r * 0.08)}" cy="${f(cy + r * 0.04)}" r="${f(r * 0.05)}" fill="#C4561E"/>` +
        // a closed bud on its own stem
        `<path d="M${f(cx + r * 0.9)},${f(cy + r * 0.9)} Q${f(cx + r * 1.3)},${f(cy + r * 2)} ${f(cx + r * 0.7)},${f(cy + r * 3.1)}" fill="none" stroke="#6B8E5A" stroke-width="1.2"/>` +
        `<ellipse cx="${f(cx + r * 0.88)}" cy="${f(cy + r * 0.78)}" rx="${f(r * 0.2)}" ry="${f(r * 0.32)}" transform="rotate(-20 ${f(cx + r * 0.88)} ${f(cy + r * 0.78)})" fill="url(#pf)" stroke="#4D6FA8" stroke-width="0.6"/>`;
    }
    case 'paisley': {
      const c = '#9A4A1E';
      let out = '';
      const corner = (x: number, y: number, rot: number) => {
        out += `<g transform="rotate(${rot} ${f(x)} ${f(y)})">`;
        out += paisley(x + W * 0.1, y + W * 0.11, W * 0.12, 30, c);
        out += paisley(x + W * 0.24, y + W * 0.06, W * 0.07, 75, c);
        out += paisley(x + W * 0.06, y + W * 0.25, W * 0.07, -10, c);
        out += starFlower(x + W * 0.2, y + W * 0.2, W * 0.035, 10, c, 'none', 1);
        for (let i = 0; i < 14; i++) {
          const a = (i / 13) * (Math.PI / 2);
          out += `<circle cx="${f(x + Math.cos(a) * W * 0.33)}" cy="${f(y + Math.sin(a) * W * 0.33)}" r="1.3" fill="${c}"/>`;
        }
        out += `<path d="M${f(x + W * 0.37)},${f(y)} A${f(W * 0.37)},${f(W * 0.37)} 0 0 1 ${f(x)},${f(y + W * 0.37)}" fill="none" stroke="${c}" stroke-width="1"/>`;
        out += '</g>';
      };
      corner(0, 0, 0);
      corner(W, H, 180);
      return out;
    }
    case 'diary': {
      let out = '';
      const top = W * 0.18;
      for (let y = top; y < H - 10; y += 30) out += `<line x1="0" y1="${f(y)}" x2="${f(W)}" y2="${f(y)}" stroke="rgba(70,110,200,0.22)" stroke-width="1"/>`;
      out += `<line x1="${f(W * 0.12)}" y1="0" x2="${f(W * 0.12)}" y2="${f(H)}" stroke="rgba(220,70,80,0.5)" stroke-width="1.2"/>`;
      out += `<line x1="${f(W * 0.12 + 3)}" y1="0" x2="${f(W * 0.12 + 3)}" y2="${f(H)}" stroke="rgba(220,70,80,0.35)" stroke-width="0.8"/>`;
      for (const t of [0.18, 0.5, 0.82]) {
        out += `<circle cx="${f(W * 0.05)}" cy="${f(H * t)}" r="${f(W * 0.018)}" fill="rgba(60,50,40,0.16)"/><circle cx="${f(W * 0.05 + 1)}" cy="${f(H * t + 1)}" r="${f(W * 0.014)}" fill="rgba(255,255,255,0.5)"/>`;
      }
      return out;
    }
    case 'eid': {
      const gold = '#B8862B';
      const cx = W * 0.82;
      const cy = W * 0.14;
      const R = W * 0.07;
      const moon = `<path d="M${f(cx + R * 0.2)},${f(cy - R)} A${f(R)},${f(R)} 0 1 0 ${f(cx + R * 0.2)},${f(cy + R)} A${f(R * 0.8)},${f(R * 0.8)} 0 1 1 ${f(cx + R * 0.2)},${f(cy - R)} Z" fill="#F3E2B5" stroke="${gold}" stroke-width="1.4"/>`;
      const star = (x: number, y: number, s: number) => {
        let d = '';
        for (let i = 0; i < 10; i++) {
          const a = (i * Math.PI) / 5 - Math.PI / 2;
          const rr = i % 2 ? s * 0.42 : s;
          d += `${i ? 'L' : 'M'}${f(x + Math.cos(a) * rr)},${f(y + Math.sin(a) * rr)}`;
        }
        return `<path d="${d}Z" fill="#F3E2B5" stroke="${gold}" stroke-width="1"/>`;
      };
      const lantern = (x: number, len: number, s: number) =>
        `<line x1="${f(x)}" y1="0" x2="${f(x)}" y2="${f(len)}" stroke="${gold}" stroke-width="1"/>` +
        `<path d="M${f(x - s * 0.5)},${f(len + s * 0.3)} L${f(x)},${f(len)} L${f(x + s * 0.5)},${f(len + s * 0.3)} L${f(x + s * 0.45)},${f(len + s * 1.3)} Q${f(x)},${f(len + s * 1.6)} ${f(x - s * 0.45)},${f(len + s * 1.3)} Z" fill="#F7EAC4" stroke="${gold}" stroke-width="1.1"/>` +
        `<line x1="${f(x)}" y1="${f(len + s * 0.4)}" x2="${f(x)}" y2="${f(len + s * 1.35)}" stroke="${gold}" stroke-width="0.6"/>` +
        `<circle cx="${f(x)}" cy="${f(len + s * 0.85)}" r="${f(s * 0.12)}" fill="#E9A23B"/>`;
      const b = W * 0.03;
      return `<rect x="${f(b)}" y="${f(b)}" width="${f(W - b * 2)}" height="${f(H - b * 2)}" fill="none" stroke="${gold}" stroke-width="1"/>` +
        `<rect x="${f(b + 5)}" y="${f(b + 5)}" width="${f(W - b * 2 - 10)}" height="${f(H - b * 2 - 10)}" fill="none" stroke="${gold}" stroke-width="0.6" opacity="0.7"/>` +
        moon + star(cx - R * 1.4, cy + R * 0.2, R * 0.32) + star(cx - R * 0.8, cy - R * 0.9, R * 0.2) +
        lantern(W * 0.16, W * 0.07, W * 0.05) + lantern(W * 0.27, W * 0.12, W * 0.04);
    }
    case 'confetti': {
      const r = rng(7);
      const cols = ['#F06292', '#FFD54F', '#4DB6AC', '#9575CD', '#FF8A65', '#64B5F6'];
      let out = '';
      for (let i = 0; i < 70; i++) {
        const band = i < 46 ? r() * H * 0.11 : H - r() * H * 0.07;
        const x = r() * W;
        const c = cols[Math.floor(r() * cols.length)];
        const k = r();
        if (k < 0.45) out += `<rect x="${f(x)}" y="${f(band)}" width="${f(5 + r() * 5)}" height="${f(3 + r() * 3)}" fill="${c}" transform="rotate(${f(r() * 180)} ${f(x)} ${f(band)})" opacity="0.85"/>`;
        else if (k < 0.8) out += `<circle cx="${f(x)}" cy="${f(band)}" r="${f(1.8 + r() * 2.2)}" fill="${c}" opacity="0.85"/>`;
        else out += `<path d="M${f(x)},${f(band)} q4,-5 8,0 t8,0" fill="none" stroke="${c}" stroke-width="1.6" stroke-linecap="round"/>`;
      }
      const bx = W * 0.86;
      const by = W * 0.17;
      const bs = W * 0.055;
      out += `<path d="M${f(bx)},${f(by + bs * 1.3)} q${f(-bs * 0.4)},${f(bs * 1.2)} ${f(bs * 0.1)},${f(bs * 2.6)}" fill="none" stroke="#9E7B6B" stroke-width="1"/>` +
        `<ellipse cx="${f(bx)}" cy="${f(by)}" rx="${f(bs)}" ry="${f(bs * 1.25)}" fill="#F48FB1" stroke="#C2185B" stroke-width="1"/>` +
        `<path d="M${f(bx - bs * 0.15)},${f(by + bs * 1.25)} L${f(bx + bs * 0.15)},${f(by + bs * 1.25)} L${f(bx)},${f(by + bs * 1.45)} Z" fill="#C2185B"/>` +
        `<ellipse cx="${f(bx - bs * 0.35)}" cy="${f(by - bs * 0.45)}" rx="${f(bs * 0.18)}" ry="${f(bs * 0.32)}" fill="#fff" opacity="0.5"/>`;
      return out;
    }
    case 'rain': {
      const r = rng(11);
      let out = '';
      for (let i = 0; i < 90; i++) {
        const x = r() * W;
        const y = r() * H * 0.26;
        const len = 10 + r() * 14;
        out += `<line x1="${f(x)}" y1="${f(y)}" x2="${f(x - len * 0.35)}" y2="${f(y + len)}" stroke="#4A6F99" stroke-width="1.3" stroke-linecap="round" opacity="${f(0.35 + r() * 0.4 - (y / (H * 0.26)) * 0.3)}"/>`;
      }
      const cx = W * 0.78;
      const cy = W * 0.1;
      const s = W * 0.09;
      out += `<path d="M${f(cx - s * 1.6)},${f(cy + s * 0.5)} a${f(s * 0.55)},${f(s * 0.55)} 0 0 1 ${f(s * 0.4)},${f(-s * 0.95)} a${f(s * 0.8)},${f(s * 0.8)} 0 0 1 ${f(s * 1.5)},${f(-s * 0.3)} a${f(s * 0.6)},${f(s * 0.6)} 0 0 1 ${f(s * 0.9)},${f(s * 0.7)} a${f(s * 0.45)},${f(s * 0.45)} 0 0 1 ${f(-s * 0.1)},${f(s * 0.55)} Z" fill="#E6EEF6" stroke="#5B7FA6" stroke-width="1.3"/>`;
      for (let i = 0; i < 4; i++) {
        const x = cx - s * 1.1 + i * s * 0.55;
        out += `<path d="M${f(x)},${f(cy + s * 0.9)} q-3,6 0,8 q3,-2 0,-8Z" fill="#7FA3C8"/>`;
      }
      return out;
    }
    case 'lace': {
      const r = W * 0.022;
      let out = '';
      const n = Math.ceil(W / (r * 2));
      for (const edge of [0, 1]) {
        const y = edge ? H : 0;
        const dir = edge ? -1 : 1;
        for (let i = 0; i < n; i++) {
          const cx = r + i * r * 2;
          out += `<path d="M${f(cx - r)},${f(y)} A${f(r)},${f(r)} 0 0 ${edge ? 1 : 0} ${f(cx + r)},${f(y)}" fill="#FFFFFF" stroke="#E8C9D1" stroke-width="1" transform="scale(1,${dir === 1 ? 1 : 1})"/>`;
          out += `<circle cx="${f(cx)}" cy="${f(y + dir * r * 0.45)}" r="${f(r * 0.22)}" fill="none" stroke="#E8C9D1" stroke-width="0.8"/>`;
        }
        out += `<line x1="0" y1="${f(y + dir * r * 1.35)}" x2="${f(W)}" y2="${f(y + dir * r * 1.35)}" stroke="#E8C9D1" stroke-width="1" stroke-dasharray="2 4"/>`;
      }
      return out;
    }
    case 'washi': {
      const tape = (x: number, y: number, w: number, rot: number, id: string, c1: string, c2: string) => {
        const h = W * 0.06;
        let zig = `M0,0`;
        for (let i = 1; i <= 6; i++) zig += ` L${i % 2 ? -3 : 0},${f((h * i) / 6)}`;
        let zig2 = `L${f(w)},${f(h)}`;
        for (let i = 5; i >= 0; i--) zig2 += ` L${f(w + (i % 2 ? 3 : 0))},${f((h * i) / 6)}`;
        return `<defs><pattern id="${id}" width="12" height="12" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="12" height="12" fill="${c1}"/><rect width="5" height="12" fill="${c2}"/></pattern></defs>` +
          `<g transform="translate(${f(x)},${f(y)}) rotate(${rot})" opacity="0.82"><path d="${zig} ${zig2} Z" fill="url(#${id})"/></g>`;
      };
      const heart = (x: number, y: number, s: number, rot: number) =>
        `<path transform="translate(${f(x)},${f(y)}) rotate(${rot}) scale(${f(s / 20)})" d="M0,6 C-2,-2 -12,-2 -10,6 C-8,12 -2,15 0,19 C2,15 8,12 10,6 C12,-2 2,-2 0,6Z" fill="none" stroke="#D2455A" stroke-width="1.6" stroke-linejoin="round"/>`;
      return tape(-W * 0.05, W * 0.12, W * 0.4, -35, 'wa', '#F8BBD0', '#FFFFFF') + tape(W * 0.72, H - W * 0.02, W * 0.4, -30, 'wb', '#B3E5FC', '#FFFFFF') +
        heart(W * 0.12, H - W * 0.16, W * 0.08, -12) + heart(W * 0.24, H - W * 0.1, W * 0.055, 10) + heart(W * 0.32, H - W * 0.18, W * 0.04, -4);
    }
    case 'twig': {
      const g = '#6B7F3A';
      let out = `<path d="M${f(W * 1.01)},${f(-W * 0.01)} Q${f(W * 0.78)},${f(W * 0.14)} ${f(W * 0.48)},${f(W * 0.08)}" fill="none" stroke="#7A5C3A" stroke-width="2" stroke-linecap="round"/>`;
      for (let i = 0; i < 10; i++) {
        const t = i / 9;
        const x = W * (1 - t * 0.5);
        const y = W * (0.01 + Math.sin(t * Math.PI * 0.85) * 0.1);
        out += leaf(x, y, W * 0.07, i % 2 ? 75 : 235, g, '#CFDCA8', 1.1);
      }
      for (const [x, y] of [[0.74, 0.16], [0.765, 0.175], [0.72, 0.185], [0.62, 0.15], [0.6, 0.165]]) out += `<circle cx="${f(W * x)}" cy="${f(W * y)}" r="${f(W * 0.014)}" fill="#C0392B"/><circle cx="${f(W * x - 1.5)}" cy="${f(W * y - 1.5)}" r="${f(W * 0.004)}" fill="#fff" opacity="0.7"/>`;
      return out;
    }
    case 'poem': {
      const c = '#7A6A55';
      const orn = (cy: number) => {
        const cx = W / 2;
        const s = W * 0.16;
        return `<path d="M${f(cx - s * 1.6)},${f(cy)} L${f(cx - s * 0.3)},${f(cy)} M${f(cx + s * 0.3)},${f(cy)} L${f(cx + s * 1.6)},${f(cy)}" stroke="${c}" stroke-width="0.9"/>` +
          `<path d="M${f(cx)},${f(cy - s * 0.18)} L${f(cx + s * 0.18)},${f(cy)} L${f(cx)},${f(cy + s * 0.18)} L${f(cx - s * 0.18)},${f(cy)} Z" fill="none" stroke="${c}" stroke-width="1"/>` +
          curl(cx - s * 0.32, cy + 2, s * 0.35, -1, c, 0.9) + curl(cx + s * 0.32, cy + 2, s * 0.35, 1, c, 0.9);
      };
      return orn(W * 0.07) + orn(H - W * 0.06);
    }
    case 'postmark':
      return stampAndPostmark(W - W * 0.23, W * 0.05, W * 0.15, 'pm');
    case 'stars': {
      const r = rng(5);
      let out = '';
      for (let i = 0; i < 80; i++) {
        const x = r() * W;
        const y = i < 56 ? r() * H * 0.22 : H - r() * H * 0.1;
        const s = 2 + r() * 5;
        out += r() < 0.6
          ? `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.35)}" fill="#F6E7C8" opacity="${f(0.4 + r() * 0.5)}"/>`
          : `<path d="M${f(x)},${f(y - s)} L${f(x + s * 0.25)},${f(y - s * 0.25)} L${f(x + s)},${f(y)} L${f(x + s * 0.25)},${f(y + s * 0.25)} L${f(x)},${f(y + s)} L${f(x - s * 0.25)},${f(y + s * 0.25)} L${f(x - s)},${f(y)} L${f(x - s * 0.25)},${f(y - s * 0.25)} Z" fill="#F6E7C8" opacity="0.85"/>`;
      }
      const cx = W * 0.8;
      const cy = W * 0.13;
      const R = W * 0.085;
      out += `<path d="M${f(cx + R * 0.3)},${f(cy - R)} A${f(R)},${f(R)} 0 1 0 ${f(cx + R * 0.3)},${f(cy + R)} A${f(R * 0.78)},${f(R * 0.78)} 0 1 1 ${f(cx + R * 0.3)},${f(cy - R)} Z" fill="#F6E7C8" opacity="0.95"/>`;
      return out;
    }
    case 'plain':
      // A plain sheet of letter paper: nothing drawn, the paper and the writing are the whole design.
      return '<g/>';
    case 'ruled-pad': {
      let out = `<line x1="${f(W * 0.07)}" y1="${f(W * 0.09)}" x2="${f(W * 0.93)}" y2="${f(W * 0.09)}" stroke="rgba(150,70,70,0.45)" stroke-width="1"/><line x1="${f(W * 0.07)}" y1="${f(W * 0.09 + 3)}" x2="${f(W * 0.93)}" y2="${f(W * 0.09 + 3)}" stroke="rgba(150,70,70,0.3)" stroke-width="0.6"/>`;
      for (let y = W * 0.2; y < H - W * 0.06; y += 30) out += `<line x1="${f(W * 0.07)}" y1="${f(y)}" x2="${f(W * 0.93)}" y2="${f(y)}" stroke="rgba(90,120,170,0.22)" stroke-width="0.8"/>`;
      return out;
    }
    case 'layered-script': {
      // Old handwritten script all over, a torn white sheet on top, a red rose at its corner.
      const r = rng(31);
      let out = '';
      // Joined-up handwriting: words made of cursive strokes (loops, humps, small o's, dips), slanted.
      const glyphs = [
        'c1.5,-1 3,-9 1.2,-10 c-1.6,-0.6 -2,6 1.8,9', // l
        'c1.5,-1.2 2.6,-3.8 1,-4 c-1.6,0 -1.6,3.6 2,4', // e
        'c0.6,-3 1.2,-4 2.2,-4 c1.2,0 1,3 1.2,4 c0.4,-3 1.2,-4 2.2,-4 c1.2,0 1,3 1.4,4', // n / m hump
        'c0,-2.6 3,-4 3.6,-2 c0.4,1.6 -2.6,3.6 -3.4,1.6 c0.8,0.6 2.4,0.6 3.4,0.4', // o
        'c0.8,-1 1.4,-3 1.6,-4 c0,2 0.2,4 1.8,4', // i
        'c1,0.8 1.6,4 0.4,7 c-1,2 -2.6,0 -0.6,-3 c1,-1.8 2.4,-4 3,-4', // g / y dip
        'c1.2,-2.4 2.8,-4 3.6,-4 c-0.6,1.6 -1.2,3.4 0.4,4', // a/u
      ];
      for (let y = 18; y < H; y += 21) {
        let x = 8 + r() * 14;
        let d = '';
        while (x < W - 30) {
          d += `M${f(x)},${f(y + (r() - 0.5) * 2)}`;
          const letters = 3 + Math.floor(r() * 6);
          let wx = 0;
          for (let i = 0; i < letters; i++) {
            const g = glyphs[Math.floor(r() * glyphs.length)];
            d += ' ' + g;
            wx += g.startsWith('c0.6,-3') ? 9 : 4.2;
          }
          x += wx + 7 + r() * 8;
        }
        out += `<path d="${d}" fill="none" stroke="#4E3B2A" stroke-width="0.85" stroke-linecap="round" stroke-linejoin="round" transform="skewX(-12)" opacity="${f(0.34 + r() * 0.16)}"/>`;
      }
      const m = W * 0.08;
      const pts: string[] = [];
      const jag = (x1: number, y1: number, x2: number, y2: number) => {
        const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 7);
        for (let i = 0; i < n; i++) {
          const t = i / n;
          const nx = y1 === y2 ? 0 : 1;
          const ny = y1 === y2 ? 1 : 0;
          const j = (r() - 0.5) * 5;
          pts.push(`${f(x1 + (x2 - x1) * t + nx * j)},${f(y1 + (y2 - y1) * t + ny * j)}`);
        }
      };
      jag(m, m, W - m, m);
      jag(W - m, m, W - m, H - m);
      jag(W - m, H - m, m, H - m);
      jag(m, H - m, m, m);
      const poly = pts.join(' ');
      out += `<polygon points="${poly}" fill="rgba(40,25,10,0.22)" transform="translate(4,7)"/><polygon points="${poly}" fill="#F6F4EF"/>`;
      // the rose
      const rx = W - m * 1.1;
      const ry = H - m * 1.6;
      const R = W * 0.09;
      out += leaf(rx - R * 1.2, ry + R * 0.6, R * 1.3, 160, '#1F3A1F', '#3E5B2E', 1) + leaf(rx - R * 0.2, ry + R * 1.1, R * 1.1, 110, '#1F3A1F', '#4A6B35', 1) + leaf(rx + R * 0.9, ry + R * 0.3, R, 30, '#1F3A1F', '#3E5B2E', 1);
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        out += `<ellipse cx="${f(rx + Math.cos(a) * R * 0.45)}" cy="${f(ry + Math.sin(a) * R * 0.4)}" rx="${f(R * 0.55)}" ry="${f(R * 0.4)}" transform="rotate(${f((a * 180) / Math.PI)} ${f(rx + Math.cos(a) * R * 0.45)} ${f(ry + Math.sin(a) * R * 0.4)})" fill="${i % 2 ? '#7B1E1E' : '#962626'}" stroke="#4A0E0E" stroke-width="0.8"/>`;
      }
      out += `<circle cx="${f(rx)}" cy="${f(ry)}" r="${f(R * 0.5)}" fill="#A8302F" stroke="#4A0E0E" stroke-width="0.8"/>`;
      out += `<path d="M${f(rx)},${f(ry)} m${f(-R * 0.1)},0 a${f(R * 0.1)},${f(R * 0.1)} 0 1 1 ${f(R * 0.2)},0 a${f(R * 0.2)},${f(R * 0.2)} 0 1 1 ${f(-R * 0.4)},0 a${f(R * 0.32)},${f(R * 0.32)} 0 1 1 ${f(R * 0.64)},0" fill="none" stroke="#4A0E0E" stroke-width="1"/>`;
      return out;
    }
    case 'antique-ruled': {
      let out = '';
      for (let y = W * 0.16; y < H - 12; y += 26) out += `<line x1="${f(W * 0.06)}" y1="${f(y)}" x2="${f(W * 0.94)}" y2="${f(y)}" stroke="rgba(110,80,50,0.22)" stroke-width="0.9"/>`;
      const ring = (cx: number, cy: number, rr: number) =>
        `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(rr)}" fill="none" stroke="rgba(120,75,35,0.16)" stroke-width="${f(rr * 0.12)}"/><circle cx="${f(cx + 2)}" cy="${f(cy - 1)}" r="${f(rr * 0.9)}" fill="none" stroke="rgba(120,75,35,0.1)" stroke-width="2"/>`;
      out += ring(W * 0.8, H * 0.82, W * 0.12) + ring(W * 0.18, H * 0.12, W * 0.07);
      return out;
    }
    case 'sketch-floral': {
      const ink = '#2B2B2B';
      const bloom = (x: number, y: number, s: number, rot: number) => starFlower(x, y, s, rot, ink, '#FBFAF6', 1);
      const daisy = (x: number, y: number, s: number) => {
        let o = '';
        for (let i = 0; i < 12; i++) o += `<path d="${petal(x, y, s, s * 0.18, i * 30)}" fill="#FBFAF6" stroke="${ink}" stroke-width="0.9"/>`;
        return o + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.22)}" fill="#FBFAF6" stroke="${ink}" stroke-width="0.9"/>`;
      };
      const bouquet = (x: number, y: number, s: number, flip: 1 | -1) => {
        let o = '';
        for (let i = 0; i < 5; i++) o += `<path d="M${f(x)},${f(y + s * 1.6)} Q${f(x + flip * (i - 2) * s * 0.25)},${f(y + s * 0.8)} ${f(x + flip * (i - 2) * s * 0.55)},${f(y + (i % 2) * s * 0.15)}" fill="none" stroke="${ink}" stroke-width="0.9"/>`;
        o += leaf(x - flip * s * 0.5, y + s * 0.9, s * 0.6, flip > 0 ? 200 : -20, ink, '#FBFAF6', 0.9) + leaf(x + flip * s * 0.45, y + s * 1.0, s * 0.55, flip > 0 ? -25 : 205, ink, '#FBFAF6', 0.9);
        o += daisy(x - flip * s * 0.6, y + s * 0.1, s * 0.42) + bloom(x + flip * s * 0.55, y + s * 0.05, s * 0.45, 20) + bloom(x, y - s * 0.25, s * 0.55, 0) + daisy(x + flip * s * 0.15, y + s * 0.45, s * 0.3);
        o += `<path d="M${f(x - s * 0.25)},${f(y + s * 1.25)} q${f(-s * 0.3)},${f(-s * 0.2)} ${f(-s * 0.3)},${f(s * 0.15)} q${f(s * 0.15)},${f(s * 0.1)} ${f(s * 0.3)},${f(-s * 0.1)} M${f(x + s * 0.25)},${f(y + s * 1.25)} q${f(s * 0.3)},${f(-s * 0.2)} ${f(s * 0.3)},${f(s * 0.15)} q${f(-s * 0.15)},${f(s * 0.1)} ${f(-s * 0.3)},${f(-s * 0.1)}" fill="none" stroke="${ink}" stroke-width="0.9"/>`;
        return o;
      };
      const corner = `<path d="M${f(W * 0.07)},${f(H - W * 0.25)} L${f(W * 0.07)},${f(H - W * 0.07)} L${f(W * 0.25)},${f(H - W * 0.07)}" fill="none" stroke="${ink}" stroke-width="1"/>` +
        `<path d="M${f(W * 0.07)},${f(H - W * 0.27)} l4,4 l-4,4 l-4,-4 Z M${f(W * 0.27)},${f(H - W * 0.07)} l4,4 l-4,4 l-4,-4 Z" transform="translate(0,-4)" fill="none" stroke="${ink}" stroke-width="0.9"/>`;
      return bouquet(W * 0.78, W * 0.1, W * 0.13, -1) + bouquet(W * 0.15, W * 0.08, W * 0.08, 1) + bouquet(W * 0.83, H - W * 0.25, W * 0.11, -1) + corner;
    }
    case 'notebook': {
      let out = '';
      for (let y = W * 0.12; y < H - 6; y += 30) out += `<line x1="0" y1="${f(y)}" x2="${f(W)}" y2="${f(y)}" stroke="rgba(150,140,120,0.35)" stroke-width="0.8"/>`;
      out += `<line x1="${f(W * 0.075)}" y1="0" x2="${f(W * 0.075)}" y2="${f(H)}" stroke="rgba(220,90,90,0.55)" stroke-width="1"/><line x1="${f(W * 0.075 + 3)}" y1="0" x2="${f(W * 0.075 + 3)}" y2="${f(H)}" stroke="rgba(220,90,90,0.35)" stroke-width="0.7"/>`;
      return out;
    }
    case 'nakshi': {
      const red = '#B22234';
      const blue = '#1F3A93';
      const b = W * 0.04;
      let out = `<g fill="none" stroke-linecap="round">`;
      out += `<rect x="${f(b)}" y="${f(b)}" width="${f(W - b * 2)}" height="${f(H - b * 2)}" stroke="${red}" stroke-width="1.6" stroke-dasharray="7 4"/>`;
      out += `<rect x="${f(b + 7)}" y="${f(b + 7)}" width="${f(W - b * 2 - 14)}" height="${f(H - b * 2 - 14)}" stroke="${blue}" stroke-width="1.3" stroke-dasharray="4 4"/>`;
      out += `<rect x="${f(b + 13)}" y="${f(b + 13)}" width="${f(W - b * 2 - 26)}" height="${f(H - b * 2 - 26)}" stroke="${red}" stroke-width="1" stroke-dasharray="3 3"/>`;
      // zig-zag stitch band at top and bottom
      for (const y of [b + 22, H - b - 22]) {
        let d = `M${f(b + 20)},${f(y)}`;
        for (let x = b + 20; x < W - b - 20; x += 10) d += ` l5,${y < H / 2 ? 5 : -5} l5,${y < H / 2 ? -5 : 5}`;
        out += `<path d="${d}" stroke="${blue}" stroke-width="1" stroke-dasharray="3 2"/>`;
      }
      out += `</g><g stroke-dasharray="3 2">`;
      for (const [x, y] of [[b + 30, b + 40], [W - b - 30, b + 40], [b + 30, H - b - 40], [W - b - 30, H - b - 40]]) out += starFlower(x, y, W * 0.05, 15, red, 'none', 1.2);
      // a stitched fish at the top
      const fx = W / 2;
      const fy = b + W * 0.085;
      const fs = W * 0.08;
      out += `<path d="M${f(fx - fs)},${f(fy)} Q${f(fx - fs * 0.2)},${f(fy - fs * 0.55)} ${f(fx + fs * 0.6)},${f(fy)} Q${f(fx - fs * 0.2)},${f(fy + fs * 0.55)} ${f(fx - fs)},${f(fy)} M${f(fx + fs * 0.6)},${f(fy)} L${f(fx + fs)},${f(fy - fs * 0.35)} L${f(fx + fs)},${f(fy + fs * 0.35)} Z" fill="none" stroke="${blue}" stroke-width="1.3"/>`;
      out += `<circle cx="${f(fx - fs * 0.6)}" cy="${f(fy - fs * 0.08)}" r="1.8" fill="${blue}"/></g>`;
      return out;
    }
    case 'alpona': {
      const terra = '#B5462B';
      const white = '#FBF4E8';
      const band = W * 0.16;
      let out = `<rect width="${f(W)}" height="${f(band)}" fill="${terra}"/><rect y="${f(H - band * 0.7)}" width="${f(W)}" height="${f(band * 0.7)}" fill="${terra}"/>`;
      const row = (y: number, s: number) => {
        let o = '';
        for (let x = s; x < W; x += s * 2.2) {
          for (let i = 0; i < 6; i++) o += `<path d="${petal(x, y, s, s * 0.32, i * 60 - 90)}" fill="none" stroke="${white}" stroke-width="1.4"/>`;
          o += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.18)}" fill="${white}"/>`;
          o += `<circle cx="${f(x + s * 1.1)}" cy="${f(y)}" r="2" fill="${white}"/>`;
        }
        return o;
      };
      out += row(band * 0.5, band * 0.28) + row(H - band * 0.35, band * 0.2);
      // a lotus medallion hanging into the page
      const cx = W / 2;
      const cy = band * 1.02;
      const R = band * 0.55;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 1.05)}" fill="${terra}"/>`;
      for (let i = 0; i < 8; i++) out += `<path d="${petal(cx, cy, R * 0.9, R * 0.3, i * 45)}" fill="none" stroke="${white}" stroke-width="1.4"/>`;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.3)}" fill="none" stroke="${white}" stroke-width="1.4"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.1)}" fill="${white}"/>`;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        out += `<circle cx="${f(cx + Math.cos(a) * R * 1.05)}" cy="${f(cy + Math.sin(a) * R * 1.05)}" r="1.8" fill="${white}"/>`;
      }
      return out;
    }
    case 'rickshaw': {
      const b = W * 0.045;
      let out = `<path fill-rule="evenodd" fill="#E91E63" d="M0,0 H${f(W)} V${f(H)} H0 Z M${f(b)},${f(b)} V${f(H - b)} H${f(W - b)} V${f(b)} Z"/>`;
      out += `<rect x="${f(b + 3)}" y="${f(b + 3)}" width="${f(W - b * 2 - 6)}" height="${f(H - b * 2 - 6)}" fill="none" stroke="#1B8A3A" stroke-width="3"/>`;
      for (let x = b; x < W; x += 14) out += `<circle cx="${f(x)}" cy="${f(b / 2)}" r="2.4" fill="#FFD600"/><circle cx="${f(x)}" cy="${f(H - b / 2)}" r="2.4" fill="#FFD600"/>`;
      for (let y = b; y < H; y += 14) out += `<circle cx="${f(b / 2)}" cy="${f(y)}" r="2.4" fill="#FFD600"/><circle cx="${f(W - b / 2)}" cy="${f(y)}" r="2.4" fill="#FFD600"/>`;
      const bloom = (x: number, y: number, s: number, c1: string, c2: string) => {
        let o = leaf(x, y, s * 1.5, 200, '#111', '#22A045', 1.4) + leaf(x, y, s * 1.5, -20, '#111', '#22A045', 1.4) + leaf(x, y, s * 1.4, 110, '#111', '#22A045', 1.4);
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          o += `<circle cx="${f(x + Math.cos(a) * s * 0.62)}" cy="${f(y + Math.sin(a) * s * 0.62)}" r="${f(s * 0.42)}" fill="${c1}" stroke="#111" stroke-width="1.4"/>`;
        }
        return o + `<circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.45)}" fill="${c2}" stroke="#111" stroke-width="1.4"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.18)}" fill="#111"/>`;
      };
      out += bloom(b + W * 0.08, b + W * 0.08, W * 0.07, '#FF4081', '#FFD600') + bloom(W - b - W * 0.08, b + W * 0.08, W * 0.07, '#FFD600', '#FF4081');
      out += bloom(b + W * 0.08, H - b - W * 0.08, W * 0.06, '#29B6F6', '#FFD600') + bloom(W - b - W * 0.08, H - b - W * 0.08, W * 0.06, '#FF7043', '#29B6F6');
      return out;
    }
    case 'music': {
      const ink = 'rgba(40,40,60,0.55)';
      const staff = (y0: number) => {
        let o = '';
        for (let i = 0; i < 5; i++) o += `<line x1="${f(W * 0.05)}" y1="${f(y0 + i * 6)}" x2="${f(W * 0.95)}" y2="${f(y0 + i * 6)}" stroke="${ink}" stroke-width="0.8"/>`;
        const r = rng(Math.round(y0));
        for (let x = W * 0.16; x < W * 0.92; x += W * 0.07 + r() * W * 0.03) {
          const ny = y0 + Math.round(r() * 8) * 3;
          o += `<ellipse cx="${f(x)}" cy="${f(ny)}" rx="3.6" ry="2.6" transform="rotate(-20 ${f(x)} ${f(ny)})" fill="${ink}"/><line x1="${f(x + 3.3)}" y1="${f(ny)}" x2="${f(x + 3.3)}" y2="${f(ny - 17)}" stroke="${ink}" stroke-width="1"/>`;
          if (r() < 0.4) o += `<path d="M${f(x + 3.3)},${f(ny - 17)} q6,3 5,10" fill="none" stroke="${ink}" stroke-width="1"/>`;
        }
        o += `<path d="M${f(W * 0.08)},${f(y0 + 28)} C${f(W * 0.06)},${f(y0 + 12)} ${f(W * 0.12)},${f(y0 - 6)} ${f(W * 0.09)},${f(y0 - 10)} C${f(W * 0.06)},${f(y0 - 4)} ${f(W * 0.1)},${f(y0 + 18)} ${f(W * 0.105)},${f(y0 + 20)} C${f(W * 0.11)},${f(y0 + 26)} ${f(W * 0.06)},${f(y0 + 26)} ${f(W * 0.075)},${f(y0 + 16)}" fill="none" stroke="${ink}" stroke-width="1.3"/>`;
        return o;
      };
      return staff(W * 0.07) + staff(H - W * 0.12);
    }
    case 'books': {
      const x = W * 0.62;
      const y = H - W * 0.06;
      const book = (bx: number, by: number, w: number, h: number, c: string, rot: number) =>
        `<g transform="rotate(${rot} ${f(bx + w / 2)} ${f(by + h / 2)})"><rect x="${f(bx)}" y="${f(by)}" width="${f(w)}" height="${f(h)}" rx="2" fill="${c}" stroke="#3A2A1A" stroke-width="1"/><line x1="${f(bx + 6)}" y1="${f(by + 3)}" x2="${f(bx + 6)}" y2="${f(by + h - 3)}" stroke="rgba(255,255,255,0.5)" stroke-width="1"/><rect x="${f(bx + w * 0.3)}" y="${f(by + h * 0.35)}" width="${f(w * 0.45)}" height="${f(h * 0.3)}" fill="rgba(255,255,255,0.35)"/></g>`;
      let out = book(x, y - W * 0.06, W * 0.3, W * 0.06, '#8E3B46', 0) + book(x + W * 0.02, y - W * 0.12, W * 0.27, W * 0.06, '#2F5D62', -2) + book(x - W * 0.01, y - W * 0.18, W * 0.3, W * 0.06, '#C9A227', 1.5);
      out += `<path d="M${f(W * 0.86)},0 L${f(W * 0.86)},${f(W * 0.2)} L${f(W * 0.885)},${f(W * 0.18)} L${f(W * 0.91)},${f(W * 0.2)} L${f(W * 0.91)},0 Z" fill="#B71C1C"/>`;
      out += `<path d="M${f(x + W * 0.24)},${f(y - W * 0.18)} q-2,-18 10,-30 q2,14 -10,30 M${f(x + W * 0.24)},${f(y - W * 0.18)} q-12,-10 -14,-24 q12,6 14,24" fill="#7CA36A" stroke="#4E7140" stroke-width="0.8"/>`;
      return out;
    }
    case 'coffee': {
      const cx = W * 0.2;
      const cy = H - W * 0.12;
      const s = W * 0.1;
      let out = `<ellipse cx="${f(cx)}" cy="${f(cy + s * 0.55)}" rx="${f(s * 1.15)}" ry="${f(s * 0.22)}" fill="#F3EEE6" stroke="#5B4030" stroke-width="1.2"/>`;
      out += `<path d="M${f(cx - s * 0.75)},${f(cy - s * 0.4)} L${f(cx - s * 0.6)},${f(cy + s * 0.45)} Q${f(cx)},${f(cy + s * 0.65)} ${f(cx + s * 0.6)},${f(cy + s * 0.45)} L${f(cx + s * 0.75)},${f(cy - s * 0.4)} Z" fill="#FFFFFF" stroke="#5B4030" stroke-width="1.2"/>`;
      out += `<ellipse cx="${f(cx)}" cy="${f(cy - s * 0.4)}" rx="${f(s * 0.75)}" ry="${f(s * 0.15)}" fill="#6F4E37" stroke="#5B4030" stroke-width="1.2"/>`;
      out += `<path d="M${f(cx + s * 0.7)},${f(cy - s * 0.2)} q${f(s * 0.45)},0 ${f(s * 0.35)},${f(s * 0.35)} q${f(-s * 0.08)},${f(s * 0.2)} ${f(-s * 0.42)},${f(s * 0.2)}" fill="none" stroke="#5B4030" stroke-width="1.2"/>`;
      for (const dx of [-0.3, 0, 0.3]) out += `<path d="M${f(cx + dx * s)},${f(cy - s * 0.65)} q-6,-8 0,-16 q6,-8 0,-16" fill="none" stroke="#9C8574" stroke-width="1" opacity="0.7"/>`;
      const ring = (x: number, y: number, rr: number) => `<circle cx="${f(x)}" cy="${f(y)}" r="${f(rr)}" fill="none" stroke="rgba(111,78,55,0.22)" stroke-width="${f(rr * 0.1)}"/>`;
      return out + ring(W * 0.8, W * 0.15, W * 0.1) + ring(W * 0.84, W * 0.13, W * 0.085);
    }
    case 'travel': {
      const ink = '#3F5E7A';
      let out = `<path d="M${f(W * 0.05)},${f(W * 0.2)} C${f(W * 0.3)},${f(W * 0.02)} ${f(W * 0.55)},${f(W * 0.24)} ${f(W * 0.8)},${f(W * 0.08)}" fill="none" stroke="${ink}" stroke-width="1.4" stroke-dasharray="5 5"/>`;
      const px = W * 0.85;
      const py = W * 0.06;
      out += `<g transform="translate(${f(px)},${f(py)}) rotate(-25) scale(${f(W / 600)})"><path d="M-18,0 L14,-2 Q20,0 14,2 Z M-2,-1 L-10,-16 L-5,-16 L6,-1 Z M-2,1 L-10,16 L-5,16 L6,1 Z M-16,-1 L-20,-8 L-17,-8 L-12,-1 Z M-16,1 L-20,8 L-17,8 L-12,1 Z" fill="${ink}"/></g>`;
      const cx = W * 0.84;
      const cy = H - W * 0.16;
      const R = W * 0.1;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R)}" fill="none" stroke="${ink}" stroke-width="1.2"/><circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.82)}" fill="none" stroke="${ink}" stroke-width="0.6"/>`;
      out += `<path d="M${f(cx)},${f(cy - R * 0.78)} L${f(cx + R * 0.14)},${f(cy - R * 0.14)} L${f(cx + R * 0.78)},${f(cy)} L${f(cx + R * 0.14)},${f(cy + R * 0.14)} L${f(cx)},${f(cy + R * 0.78)} L${f(cx - R * 0.14)},${f(cy + R * 0.14)} L${f(cx - R * 0.78)},${f(cy)} L${f(cx - R * 0.14)},${f(cy - R * 0.14)} Z" fill="#E9EEF3" stroke="${ink}" stroke-width="1"/>`;
      out += `<path d="M${f(cx)},${f(cy - R * 0.78)} L${f(cx + R * 0.14)},${f(cy - R * 0.14)} L${f(cx)},${f(cy)} Z" fill="#C8553D"/>`;
      out += `<text x="${f(cx)}" y="${f(cy - R * 1.12)}" text-anchor="middle" font-size="${f(R * 0.32)}" font-family="Georgia, serif" fill="${ink}">N</text>`;
      for (let i = 0; i < 4; i++) out += `<path d="M0,${f(H - W * (0.05 + i * 0.05))} q${f(W * 0.15)},${f(-W * 0.06)} ${f(W * 0.3)},0 t${f(W * 0.25)},${f(-W * 0.02)}" fill="none" stroke="${ink}" stroke-width="0.6" opacity="0.35"/>`;
      return out;
    }
    case 'cricket': {
      let out = '';
      for (let x = 0; x < W; x += 5) {
        const h = 6 + ((x * 37) % 9);
        out += `<path d="M${f(x)},${f(H)} q1,-${h / 2} ${((x * 13) % 5) - 2},-${h}" fill="none" stroke="#5E8C3A" stroke-width="1.2" opacity="0.8"/>`;
      }
      const sx = W * 0.12;
      const sy = H - W * 0.05;
      for (const dx of [0, 9, 18]) out += `<rect x="${f(sx + dx)}" y="${f(sy - W * 0.17)}" width="4" height="${f(W * 0.17)}" rx="1.5" fill="#E8D3A8" stroke="#7A5C3A" stroke-width="0.9"/>`;
      out += `<rect x="${f(sx - 1)}" y="${f(sy - W * 0.17 - 3)}" width="11" height="3" rx="1" fill="#C9A577" stroke="#7A5C3A" stroke-width="0.7"/><rect x="${f(sx + 10)}" y="${f(sy - W * 0.17 - 3)}" width="11" height="3" rx="1" fill="#C9A577" stroke="#7A5C3A" stroke-width="0.7"/>`;
      const bx = W * 0.8;
      const by = H - W * 0.17;
      out += `<g transform="rotate(35 ${f(bx)} ${f(by)})"><rect x="${f(bx - W * 0.03)}" y="${f(by - W * 0.12)}" width="${f(W * 0.06)}" height="${f(W * 0.2)}" rx="${f(W * 0.012)}" fill="#E6C98E" stroke="#7A5C3A" stroke-width="1.2"/><rect x="${f(bx - W * 0.008)}" y="${f(by - W * 0.21)}" width="${f(W * 0.016)}" height="${f(W * 0.09)}" fill="#3B3B3B"/></g>`;
      const cx = W * 0.64;
      const cy = H - W * 0.08;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(W * 0.03)}" fill="#C62828" stroke="#7F1414" stroke-width="1"/><path d="M${f(cx - W * 0.03)},${f(cy)} q${f(W * 0.03)},${f(-W * 0.012)} ${f(W * 0.06)},0" fill="none" stroke="#FFF" stroke-width="0.8" stroke-dasharray="2 1.5"/>`;
      return out;
    }
    case 'cat': {
      const ink = '#3A3A3A';
      const cx = W * 0.5;
      const cy = H + W * 0.02;
      const R = W * 0.13;
      let out = `<path d="M${f(cx - R)},${f(cy)} A${f(R)},${f(R * 0.85)} 0 0 1 ${f(cx + R)},${f(cy)} Z" fill="#F2E6D8" stroke="${ink}" stroke-width="1.4"/>`;
      out += `<path d="M${f(cx - R * 0.85)},${f(cy - R * 0.45)} L${f(cx - R * 0.7)},${f(cy - R * 1.15)} L${f(cx - R * 0.3)},${f(cy - R * 0.78)} Z M${f(cx + R * 0.85)},${f(cy - R * 0.45)} L${f(cx + R * 0.7)},${f(cy - R * 1.15)} L${f(cx + R * 0.3)},${f(cy - R * 0.78)} Z" fill="#F2E6D8" stroke="${ink}" stroke-width="1.4" stroke-linejoin="round"/>`;
      out += `<ellipse cx="${f(cx - R * 0.35)}" cy="${f(cy - R * 0.4)}" rx="3" ry="4.5" fill="${ink}"/><ellipse cx="${f(cx + R * 0.35)}" cy="${f(cy - R * 0.4)}" rx="3" ry="4.5" fill="${ink}"/>`;
      out += `<path d="M${f(cx - 3)},${f(cy - R * 0.2)} l3,3 l3,-3 Z" fill="#E88A9A"/>`;
      for (const s of [-1, 1]) for (const k of [-0.1, 0.05]) out += `<line x1="${f(cx + s * R * 0.2)}" y1="${f(cy - R * (0.12 + k))}" x2="${f(cx + s * R * 1.15)}" y2="${f(cy - R * (0.18 + k * 2))}" stroke="${ink}" stroke-width="0.8"/>`;
      const paw = (x: number, y: number, rot: number) => `<g transform="rotate(${rot} ${f(x)} ${f(y)})" fill="rgba(90,70,60,0.35)"><ellipse cx="${f(x)}" cy="${f(y)}" rx="5" ry="4"/><circle cx="${f(x - 5)}" cy="${f(y - 6)}" r="1.8"/><circle cx="${f(x - 1.6)}" cy="${f(y - 8)}" r="1.8"/><circle cx="${f(x + 2)}" cy="${f(y - 8)}" r="1.8"/><circle cx="${f(x + 5.4)}" cy="${f(y - 6)}" r="1.8"/></g>`;
      return out + paw(W * 0.78, W * 0.1, 20) + paw(W * 0.86, W * 0.17, 30) + paw(W * 0.8, W * 0.25, 15);
    }
    case 'crayon': {
      const r = rng(17);
      const wob = (x1: number, y1: number, x2: number, y2: number, c: string) => {
        let d = `M${f(x1)},${f(y1)}`;
        const n = Math.ceil(Math.hypot(x2 - x1, y2 - y1) / 14);
        for (let i = 1; i <= n; i++) d += ` L${f(x1 + ((x2 - x1) * i) / n + (r() - 0.5) * 3)},${f(y1 + ((y2 - y1) * i) / n + (r() - 0.5) * 3)}`;
        return `<path d="${d}" fill="none" stroke="${c}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round" opacity="0.8"/>`;
      };
      const m = W * 0.035;
      let out = wob(m, m, W - m, m, '#E53935') + wob(W - m, m, W - m, H - m, '#1E88E5') + wob(W - m, H - m, m, H - m, '#43A047') + wob(m, H - m, m, m, '#FDD835');
      const sx = W * 0.15;
      const sy = W * 0.15;
      out += `<circle cx="${f(sx)}" cy="${f(sy)}" r="${f(W * 0.045)}" fill="#FFD54F" stroke="#F9A825" stroke-width="2.4"/>`;
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2;
        out += `<line x1="${f(sx + Math.cos(a) * W * 0.06)}" y1="${f(sy + Math.sin(a) * W * 0.06)}" x2="${f(sx + Math.cos(a) * W * 0.085)}" y2="${f(sy + Math.sin(a) * W * 0.085)}" stroke="#F9A825" stroke-width="2.4" stroke-linecap="round"/>`;
      }
      const hx = W * 0.72;
      const hy = H - W * 0.2;
      const hs = W * 0.13;
      out += `<rect x="${f(hx)}" y="${f(hy)}" width="${f(hs)}" height="${f(hs * 0.8)}" fill="none" stroke="#E53935" stroke-width="2.6" stroke-linejoin="round"/><path d="M${f(hx - 6)},${f(hy)} L${f(hx + hs / 2)},${f(hy - hs * 0.55)} L${f(hx + hs + 6)},${f(hy)}" fill="none" stroke="#8E24AA" stroke-width="2.6" stroke-linejoin="round"/><rect x="${f(hx + hs * 0.38)}" y="${f(hy + hs * 0.38)}" width="${f(hs * 0.24)}" height="${f(hs * 0.42)}" fill="none" stroke="#6D4C41" stroke-width="2.4"/>`;
      return out;
    }
    case 'islamic': {
      const teal = '#1F6F6B';
      const gold = '#B8862B';
      const star8 = (x: number, y: number, s: number) =>
        `<rect x="${f(x - s)}" y="${f(y - s)}" width="${f(s * 2)}" height="${f(s * 2)}" fill="none" stroke="${teal}" stroke-width="1.1"/><rect x="${f(x - s)}" y="${f(y - s)}" width="${f(s * 2)}" height="${f(s * 2)}" transform="rotate(45 ${f(x)} ${f(y)})" fill="none" stroke="${teal}" stroke-width="1.1"/><circle cx="${f(x)}" cy="${f(y)}" r="${f(s * 0.35)}" fill="none" stroke="${gold}" stroke-width="1"/>`;
      let out = '';
      const s = W * 0.028;
      for (let x = s * 1.6; x < W; x += s * 3.2) out += star8(x, s * 1.8, s) + star8(x, H - s * 1.8, s);
      out += `<line x1="0" y1="${f(s * 3.6)}" x2="${f(W)}" y2="${f(s * 3.6)}" stroke="${gold}" stroke-width="1"/><line x1="0" y1="${f(H - s * 3.6)}" x2="${f(W)}" y2="${f(H - s * 3.6)}" stroke="${gold}" stroke-width="1"/>`;
      const ax = W / 2;
      const ay = s * 4.6;
      const aw = W * 0.2;
      out += `<path d="M${f(ax - aw / 2)},${f(ay + aw * 0.75)} L${f(ax - aw / 2)},${f(ay + aw * 0.35)} Q${f(ax - aw / 2)},${f(ay + aw * 0.05)} ${f(ax)},${f(ay - aw * 0.1)} Q${f(ax + aw / 2)},${f(ay + aw * 0.05)} ${f(ax + aw / 2)},${f(ay + aw * 0.35)} L${f(ax + aw / 2)},${f(ay + aw * 0.75)}" fill="none" stroke="${gold}" stroke-width="1.4"/>`;
      const R = aw * 0.16;
      const mx = ax;
      const my = ay + aw * 0.32;
      out += `<path d="M${f(mx + R * 0.2)},${f(my - R)} A${f(R)},${f(R)} 0 1 0 ${f(mx + R * 0.2)},${f(my + R)} A${f(R * 0.8)},${f(R * 0.8)} 0 1 1 ${f(mx + R * 0.2)},${f(my - R)} Z" fill="${gold}"/>`;
      return out;
    }
    case 'sorry': {
      const cx = W * 0.8;
      const cy = W * 0.12;
      const s = W * 0.08;
      let out = `<path d="M${f(cx - s * 1.6)},${f(cy + s * 0.5)} a${f(s * 0.55)},${f(s * 0.55)} 0 0 1 ${f(s * 0.4)},${f(-s * 0.95)} a${f(s * 0.8)},${f(s * 0.8)} 0 0 1 ${f(s * 1.5)},${f(-s * 0.3)} a${f(s * 0.6)},${f(s * 0.6)} 0 0 1 ${f(s * 0.9)},${f(s * 0.7)} a${f(s * 0.45)},${f(s * 0.45)} 0 0 1 ${f(-s * 0.1)},${f(s * 0.55)} Z" fill="#E3E7EE" stroke="#6B7A90" stroke-width="1.3"/>`;
      for (let i = 0; i < 3; i++) out += `<path d="M${f(cx - s * 0.9 + i * s * 0.6)},${f(cy + s * 0.9)} q-3,6 0,8 q3,-2 0,-8Z" fill="#8FA6C4"/>`;
      const hx = W * 0.5;
      const hy = H - W * 0.14;
      const hs = W * 0.09;
      out += `<path transform="translate(${f(hx)},${f(hy)}) scale(${f(hs / 20)})" d="M0,6 C-2,-2 -12,-2 -10,6 C-8,12 -2,15 0,19 C2,15 8,12 10,6 C12,-2 2,-2 0,6Z" fill="#F48FB1" stroke="#C2185B" stroke-width="1.2"/>`;
      out += `<g transform="rotate(-30 ${f(hx)} ${f(hy + hs * 0.4)})"><rect x="${f(hx - hs * 0.55)}" y="${f(hy + hs * 0.28)}" width="${f(hs * 1.1)}" height="${f(hs * 0.26)}" rx="${f(hs * 0.12)}" fill="#F5D6B8" stroke="#B08A68" stroke-width="0.8"/><circle cx="${f(hx - 2)}" cy="${f(hy + hs * 0.41)}" r="0.9" fill="#B08A68"/><circle cx="${f(hx + 2)}" cy="${f(hy + hs * 0.41)}" r="0.9" fill="#B08A68"/></g>`;
      return out;
    }
    case 'sunflower': {
      const cx = W * 0.84;
      const cy = H - W * 0.14;
      const R = W * 0.1;
      let out = leaf(cx - R * 0.6, cy + R * 0.9, R * 1.2, 200, '#4E7140', '#7CA36A', 1) + leaf(cx + R * 0.3, cy + R * 1.0, R, 120, '#4E7140', '#7CA36A', 1);
      for (let i = 0; i < 16; i++) out += `<path d="${petal(cx, cy, R * 1.15, R * 0.22, i * 22.5)}" fill="${i % 2 ? '#F9C622' : '#F4B400'}" stroke="#C78F00" stroke-width="0.8"/>`;
      out += `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(R * 0.45)}" fill="#6B3E1E"/>`;
      const r = rng(4);
      for (let i = 0; i < 30; i++) {
        const a = r() * Math.PI * 2;
        const d = Math.sqrt(r()) * R * 0.4;
        out += `<circle cx="${f(cx + Math.cos(a) * d)}" cy="${f(cy + Math.sin(a) * d)}" r="1.1" fill="#3E2212"/>`;
      }
      return out;
    }
    default:
      return '';
  }
}

/** The decoration for a paper template, as an SVG string of W×H (null if the key has none). */
export function decorSvg(key: string | null | undefined, W: number, H: number): string | null {
  const t = templateMeta(key);
  if (!t || W <= 0 || H <= 0) return null;
  const body = decorBody(t.decor, W, H);
  if (!body) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}">${body}</svg>`;
}

// ── envelopes (rendered to images by the backend's generator) ───────────────

/** A full envelope front for a cover template: base colour + its pattern, W×H (about 1200×780). */
export function coverSvg(key: string, W: number, H: number): string | null {
  const t = COVER_TEMPLATES.find((c) => c.key === key);
  if (!t) return null;
  const brown = '#8A5A35';
  let body = '';
  switch (t.decor) {
    case 'env-vine': {
      const r = rng(3);
      for (let y = -40; y < H + 60; y += 150) {
        for (let x = -40 + ((y / 150) % 2) * 90; x < W + 60; x += 180) {
          const jx = x + (r() - 0.5) * 30;
          const jy = y + (r() - 0.5) * 30;
          body += `<path d="M${f(jx - 60)},${f(jy + 50)} C${f(jx - 30)},${f(jy + 10)} ${f(jx + 30)},${f(jy + 70)} ${f(jx + 70)},${f(jy + 30)}" fill="none" stroke="${brown}" stroke-width="2"/>`;
          body += curl(jx + 70, jy + 30, 20, 1, brown, 2) + leaf(jx - 20, jy + 32, 26, 200, brown, '#E7D3B3', 1.6);
          body += starFlower(jx, jy, 34 + r() * 8, r() * 70, brown, '#EBD7BA', 1.8);
        }
      }
      break;
    }
    case 'env-airmail':
      body = airmailBorder(W, H, 34, 'ea') + stampAndPostmark(W - 230, 70, 150, 'es') +
        `<g transform="translate(80,90)"><rect width="300" height="80" fill="none" stroke="#1F4E99" stroke-width="3" rx="4"/><text x="150" y="53" text-anchor="middle" font-size="34" font-family="Georgia, serif" font-weight="bold" fill="#1F4E99" letter-spacing="3">BY AIR MAIL</text></g>`;
      break;
    case 'env-pressed':
      // One big pressed flower in the middle of the front, like a stamp of watercolour.
      body = `<g transform="translate(${f(W * 0.5 - W * 0.8 * 0.5)},${f(H * 0.5 - W * 0.8 * 0.15)})">${decorBody('pressed-flower', W * 0.8, W * 0.8)}</g>`;
      break;
    case 'env-paisley': {
      for (let y = 40; y < H + 40; y += 120) {
        for (let x = 40 + ((y / 120) % 2) * 70; x < W + 40; x += 140) body += paisley(x, y, 46, ((x + y) % 4) * 45, '#E9B872');
      }
      break;
    }
    case 'env-twine':
      body = `<path d="M${f(W * 0.62)},0 L${f(W * 0.6)},${f(H)}" stroke="#8B6B3E" stroke-width="7"/><path d="M${f(W * 0.62)},0 L${f(W * 0.6)},${f(H)}" stroke="#D8BE8C" stroke-width="2" stroke-dasharray="6 5"/>` +
        `<path d="M0,${f(H * 0.55)} L${f(W)},${f(H * 0.52)}" stroke="#8B6B3E" stroke-width="7"/><path d="M0,${f(H * 0.55)} L${f(W)},${f(H * 0.52)}" stroke="#D8BE8C" stroke-width="2" stroke-dasharray="6 5"/>` +
        `<path d="M${f(W * 0.61)},${f(H * 0.535)} c-60,-50 -90,10 0,0 c60,-55 95,8 0,0" fill="none" stroke="#8B6B3E" stroke-width="6"/>` +
        `<g transform="translate(${f(W * 0.66)},${f(H * 0.6)}) rotate(14)"><path d="M0,0 L150,0 L180,38 L150,76 L0,76 Z" fill="#F7EEDC" stroke="#8B6B3E" stroke-width="2"/><circle cx="155" cy="38" r="7" fill="none" stroke="#8B6B3E" stroke-width="2"/><path d="M162,38 L210,10" stroke="#8B6B3E" stroke-width="2"/></g>`;
      break;
    case 'env-eid': {
      body = decorBody('eid', W, H).replace(/#F3E2B5/g, '#E8C978').replace(/#F7EAC4/g, '#E8C978');
      const er = rng(20);
      for (let i = 0; i < 30; i++) {
        const r = er;
        body += `<circle cx="${f(r() * W)}" cy="${f(r() * H)}" r="${f(1.5 + r() * 2)}" fill="#E8C978" opacity="0.6"/>`;
      }
      break;
    }
    case 'env-confetti':
      body = decorBody('confetti', W, H * 4.2);
      break;
    case 'env-script': {
      // The old script all over, and the rose, without the white sheet.
      const parts = decorBody('layered-script', W, H).split('<polygon');
      body = parts[0] + (parts[2] ? parts[2].slice(parts[2].indexOf('/>') + 2) : '');
      break;
    }
    case 'env-sketch':
      body = decorBody('sketch-floral', W, H * 1.6);
      break;
    case 'env-nakshi':
      body = decorBody('nakshi', W, H);
      break;
    case 'env-alpona': {
      // White alpona on terracotta all over.
      const white = '#FBF4E8';
      for (let y = 70; y < H; y += 150) {
        for (let x = 80 + ((y / 150) % 2) * 110; x < W; x += 220) {
          for (let i = 0; i < 8; i++) body += `<path d="${petal(x, y, 46, 15, i * 45)}" fill="none" stroke="${white}" stroke-width="2.2"/>`;
          body += `<circle cx="${f(x)}" cy="${f(y)}" r="12" fill="none" stroke="${white}" stroke-width="2.2"/><circle cx="${f(x)}" cy="${f(y)}" r="4" fill="${white}"/>`;
          for (let i = 0; i < 12; i++) body += `<circle cx="${f(x + Math.cos((i * Math.PI) / 6) * 58)}" cy="${f(y + Math.sin((i * Math.PI) / 6) * 58)}" r="2.6" fill="${white}"/>`;
        }
      }
      break;
    }
    case 'env-rickshaw':
      body = decorBody('rickshaw', W, H);
      break;
    case 'env-islamic': {
      const gold = '#D9B45A';
      const s = 26;
      for (let y = s; y < H; y += s * 2.6) {
        for (let x = s + ((y / (s * 2.6)) % 2) * s * 1.3; x < W; x += s * 2.6) {
          body += `<rect x="${f(x - s * 0.7)}" y="${f(y - s * 0.7)}" width="${f(s * 1.4)}" height="${f(s * 1.4)}" fill="none" stroke="${gold}" stroke-width="1.6" opacity="0.8"/><rect x="${f(x - s * 0.7)}" y="${f(y - s * 0.7)}" width="${f(s * 1.4)}" height="${f(s * 1.4)}" transform="rotate(45 ${f(x)} ${f(y)})" fill="none" stroke="${gold}" stroke-width="1.6" opacity="0.8"/>`;
        }
      }
      break;
    }
    case 'env-stars': {
      const r = rng(9);
      for (let i = 0; i < 160; i++) {
        const x = r() * W;
        const y = r() * H;
        body += `<circle cx="${f(x)}" cy="${f(y)}" r="${f(0.8 + r() * 2.2)}" fill="#F6E7C8" opacity="${f(0.3 + r() * 0.6)}"/>`;
      }
      body += `<path d="M${f(W * 0.82)},${f(H * 0.12)} A${f(H * 0.16)},${f(H * 0.16)} 0 1 0 ${f(W * 0.82)},${f(H * 0.44)} A${f(H * 0.125)},${f(H * 0.125)} 0 1 1 ${f(W * 0.82)},${f(H * 0.12)} Z" fill="#F6E7C8"/>`;
      break;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${f(W)}" height="${f(H)}" viewBox="0 0 ${f(W)} ${f(H)}"><rect width="${f(W)}" height="${f(H)}" fill="${t.base}"/>${body}</svg>`;
}
