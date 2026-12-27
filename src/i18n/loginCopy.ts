import type { AppLanguage } from '../services/chatPrefs';
import type { Failed } from '../services/loginApi';

/** Texts of logging in with a password, the code for a new phone, and a forgotten password. */
const en = {
  title: 'Welcome back', body: 'Log in with your Hopenity email, phone number or username.',
  id: 'Email, phone or username', password: 'Password', show: 'Show password', hide: 'Hide password',
  login: 'Log in', forgot: 'Forgot password?',
  knownBody: 'Enter your password to open this account again.', notYou: 'Use another account',
  noId: 'Enter your email, phone number or username.', noPassword: 'Enter your password.',
  badEmail: 'This email is not complete. It should look like name@mail.com.',
  badPhone: 'This phone number is not right. It should have 11 digits, like 01712345678.',
  badUsername: 'This username is not right. Use at least 3 letters, numbers, dots or underscores, without spaces.',
  noEmailAccount: 'No account uses this email. Check the spelling.',
  noPhoneAccount: 'No account uses this phone number. Check the digits.',
  noUsernameAccount: 'No account has this username. Check the spelling.',

  waitTitle: 'Is this you?', waitBody: 'This phone is new to your account. Open Hopenity on a phone where you are already logged in, and approve this login.',
  thisPhone: 'This phone', waiting: 'Waiting for your approval', left: '{t} left', approved: 'Approved. Logging you in…',
  denied: 'This login was denied', deniedBody: 'If that was not you, change your password in Hopenity.',
  expired: 'This request has expired', expiredBody: 'Log in again to get a new one.',
  useCode: 'Use a code instead', again: 'Log in again', retry: 'Try again',

  codeTitle: 'Enter the code', codeSent: 'We sent a 6-digit code to {to}.', codeSending: 'Sending you a 6-digit code…',
  codeWhy: 'This phone is new to your account, so we check that it is you.',
  codeBox: '6-digit code', verify: 'Verify', resend: 'Send a new code', resendIn: 'New code in {t}', spam: 'Not there? Look in your spam folder too.',

  resetTitle: 'Reset your password', resetBody: 'Enter the email or phone number on your account and we will send you a 6-digit code.',
  resetId: 'Email or phone number', resetSend: 'Send code', resetBadId: 'Enter your email or your phone number (01XXXXXXXXX). A username does not work here.',
  resetSent: 'If {to} has an account, a 6-digit code is on its way.', newPassword: 'New password', short: 'At least 6 characters',
  resetDo: 'Save new password', resetDone: 'Password changed', resetDoneBody: 'Log in with your new password.', change: 'Change',

  offline: 'No connection. Check your internet and try again.',
  no_account: 'No account found. Check what you typed.',
  wrong_password: 'Wrong password. Try again, or tap "Forgot password?".',
  wrong: 'The email, phone, username or password is not right.',
  google: 'This account uses Google. Log in through the Hopenity app, or tap "Forgot password?" to set a password.',
  too_many: 'Too many tries. Wait a few minutes and try again.',
  code_wrong: 'That code is wrong or too old. Try again or get a new one.',
  closed: 'This login request has ended. Log in again.',
  no_address: 'We cannot send a code for this login. Approve it in Hopenity, or log in with your email.',
  deleting: 'This account is set to be deleted. Open Hopenity if you want to keep it.',
  phone_off: 'We cannot send text messages right now. Log in with your email instead.',
  server: 'Something went wrong. Please try again.',
};

export type LoginCopy = typeof en;

const bn: LoginCopy = {
  title: 'আবার স্বাগতম', body: 'আপনার Hopenity ইমেইল, ফোন নম্বর বা ইউজারনেম দিয়ে লগইন করুন।',
  id: 'ইমেইল, ফোন বা ইউজারনেম', password: 'পাসওয়ার্ড', show: 'পাসওয়ার্ড দেখান', hide: 'পাসওয়ার্ড লুকান',
  login: 'লগইন', forgot: 'পাসওয়ার্ড ভুলে গেছেন?',
  knownBody: 'অ্যাকাউন্টটি আবার খুলতে আপনার পাসওয়ার্ড দিন।', notYou: 'অন্য অ্যাকাউন্ট ব্যবহার করুন',
  noId: 'আপনার ইমেইল, ফোন নম্বর বা ইউজারনেম লিখুন।', noPassword: 'আপনার পাসওয়ার্ড লিখুন।',
  badEmail: 'ইমেইলটি সম্পূর্ণ নয়। এমন হবে: name@mail.com',
  badPhone: 'ফোন নম্বরটি ঠিক নয়। ১১ সংখ্যার হবে, যেমন 01712345678',
  badUsername: 'ইউজারনেমটি ঠিক নয়। অন্তত ৩টি ইংরেজি অক্ষর, সংখ্যা, ডট বা আন্ডারস্কোর দিন, ফাঁকা জায়গা ছাড়া।',
  noEmailAccount: 'এই ইমেইলে কোনো অ্যাকাউন্ট নেই। বানান দেখে নিন।',
  noPhoneAccount: 'এই ফোন নম্বরে কোনো অ্যাকাউন্ট নেই। সংখ্যাগুলো দেখে নিন।',
  noUsernameAccount: 'এই ইউজারনেমে কোনো অ্যাকাউন্ট নেই। বানান দেখে নিন।',

  waitTitle: 'এটা কি আপনি?', waitBody: 'এই ফোনটি আপনার অ্যাকাউন্টে নতুন। যে ফোনে আগে থেকে লগইন করা আছে, সেখানে Hopenity খুলে এই লগইন অনুমোদন করুন।',
  thisPhone: 'এই ফোন', waiting: 'আপনার অনুমোদনের অপেক্ষায়', left: '{t} বাকি', approved: 'অনুমোদন হয়েছে। লগইন হচ্ছে…',
  denied: 'এই লগইন বাতিল করা হয়েছে', deniedBody: 'আপনি বাতিল না করলে Hopenity-তে পাসওয়ার্ড বদলে নিন।',
  expired: 'এই অনুরোধের সময় শেষ', expiredBody: 'নতুন অনুরোধ পেতে আবার লগইন করুন।',
  useCode: 'কোড দিয়ে লগইন করুন', again: 'আবার লগইন করুন', retry: 'আবার চেষ্টা করুন',

  codeTitle: 'কোডটি লিখুন', codeSent: '{to} ঠিকানায় ৬ সংখ্যার কোড পাঠিয়েছি।', codeSending: 'আপনাকে ৬ সংখ্যার কোড পাঠাচ্ছি…',
  codeWhy: 'এই ফোনটি আপনার অ্যাকাউন্টে নতুন, তাই নিশ্চিত হচ্ছি যে এটা আপনি।',
  codeBox: '৬ সংখ্যার কোড', verify: 'নিশ্চিত করুন', resend: 'নতুন কোড পাঠান', resendIn: 'নতুন কোড {t} পরে', spam: 'কোড পাননি? স্প্যাম ফোল্ডারও দেখুন।',

  resetTitle: 'পাসওয়ার্ড রিসেট করুন', resetBody: 'আপনার অ্যাকাউন্টের ইমেইল বা ফোন নম্বর দিন, আমরা ৬ সংখ্যার কোড পাঠাব।',
  resetId: 'ইমেইল বা ফোন নম্বর', resetSend: 'কোড পাঠান', resetBadId: 'আপনার ইমেইল বা ফোন নম্বর (01XXXXXXXXX) লিখুন। এখানে ইউজারনেম চলবে না।',
  resetSent: '{to} দিয়ে অ্যাকাউন্ট থাকলে ৬ সংখ্যার কোড পৌঁছে যাবে।', newPassword: 'নতুন পাসওয়ার্ড', short: 'অন্তত ৬ অক্ষর',
  resetDo: 'নতুন পাসওয়ার্ড সেভ করুন', resetDone: 'পাসওয়ার্ড বদলেছে', resetDoneBody: 'নতুন পাসওয়ার্ড দিয়ে লগইন করুন।', change: 'বদলান',

  offline: 'ইন্টারনেট নেই। সংযোগ দেখে আবার চেষ্টা করুন।',
  no_account: 'কোনো অ্যাকাউন্ট পাওয়া যায়নি। যা লিখেছেন দেখে নিন।',
  wrong_password: 'পাসওয়ার্ড ভুল। আবার চেষ্টা করুন, অথবা "পাসওয়ার্ড ভুলে গেছেন?" চাপুন।',
  wrong: 'ইমেইল, ফোন, ইউজারনেম বা পাসওয়ার্ড ঠিক নয়।',
  google: 'এই অ্যাকাউন্ট Google দিয়ে খোলা। Hopenity অ্যাপ দিয়ে লগইন করুন, অথবা "পাসওয়ার্ড ভুলে গেছেন?" চেপে পাসওয়ার্ড দিন।',
  too_many: 'অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পরে আবার চেষ্টা করুন।',
  code_wrong: 'কোডটি ভুল বা পুরোনো। আবার চেষ্টা করুন বা নতুন কোড নিন।',
  closed: 'এই লগইন অনুরোধ শেষ হয়ে গেছে। আবার লগইন করুন।',
  no_address: 'এই লগইনের জন্য কোড পাঠানো যাচ্ছে না। Hopenity-তে অনুমোদন করুন, অথবা ইমেইল দিয়ে লগইন করুন।',
  deleting: 'এই অ্যাকাউন্ট মুছে ফেলার জন্য নির্ধারিত। রাখতে চাইলে Hopenity খুলুন।',
  phone_off: 'এখন এসএমএস পাঠানো যাচ্ছে না। ইমেইল দিয়ে লগইন করুন।',
  server: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',
};

export const loginCopy = (lang: AppLanguage): LoginCopy => (lang === 'bn' ? bn : en);

/** The line to show for a failure: our own words, or the server's when it has something particular to say. */
export const problemText = (f: Failed, t: LoginCopy): string => (f.why === 'server' && f.message ? f.message : t[f.why]);
