import type { AppLanguage } from '../services/chatPrefs';

const en = {
  title: 'QR Code', mine: 'My Code', scan: 'Scan',
  myCode: 'My QR Code', myCodeSub: 'Let people scan it to chat with you', scanCode: 'Scan QR',
  onCard: 'Scan to chat with me on HopeChat',
  note: 'Anyone with this code can message you.',
  share: 'Share', copy: 'Copy Link', copied: 'Link copied',
  shareText: 'Chat with me on HopeChat:', shareFailed: "Couldn't share the code. Please try again.",
  noCode: "Your code isn't ready. Sign in again to see it.",
  point: "Point the camera at a friend's HopeChat code", looking: 'Finding this person…',
  allowTitle: 'Allow the camera to scan', allow: 'Allow Camera', noCamera: 'No camera on this device', cameraFailed: "Couldn't open the camera. Please try again.",
  notOurs: 'This is not a HopeChat code', own: 'This is your own code',
  none: "We couldn't find this person", failed: "Couldn't check the code. Check your internet and try again.",
  message: 'Message', again: 'Scan Again', light: 'Light',
};
export type QrCopy = { [K in keyof typeof en]: string };

const bn: QrCopy = {
  title: 'কিউআর কোড', mine: 'আমার কোড', scan: 'স্ক্যান',
  myCode: 'আমার কিউআর কোড', myCodeSub: 'স্ক্যান করে যে কেউ আপনার সঙ্গে চ্যাট করতে পারবে', scanCode: 'কিউআর স্ক্যান',
  onCard: 'HopeChat-এ আমার সঙ্গে চ্যাট করতে স্ক্যান করুন',
  note: 'এই কোড যার কাছে থাকবে, সে আপনাকে মেসেজ দিতে পারবে।',
  share: 'শেয়ার', copy: 'লিংক কপি', copied: 'লিংক কপি হয়েছে',
  shareText: 'HopeChat-এ আমার সঙ্গে চ্যাট করুন:', shareFailed: 'কোড শেয়ার হয়নি। আবার চেষ্টা করুন।',
  noCode: 'আপনার কোড তৈরি হয়নি। দেখতে আবার সাইন ইন করুন।',
  point: 'বন্ধুর HopeChat কোডের দিকে ক্যামেরা ধরুন', looking: 'খোঁজা হচ্ছে…',
  allowTitle: 'স্ক্যান করতে ক্যামেরা চালু করুন', allow: 'ক্যামেরা চালু করুন', noCamera: 'এই ফোনে ক্যামেরা নেই', cameraFailed: 'ক্যামেরা খোলা যায়নি। আবার চেষ্টা করুন।',
  notOurs: 'এটা HopeChat কোড নয়', own: 'এটা আপনার নিজের কোড',
  none: 'এই মানুষকে পাওয়া যায়নি', failed: 'কোড দেখা যায়নি। ইন্টারনেট দেখে আবার চেষ্টা করুন।',
  message: 'মেসেজ দিন', again: 'আবার স্ক্যান', light: 'আলো',
};

export const qrCopy = (lang: AppLanguage): QrCopy => (lang === 'bn' ? bn : en);
