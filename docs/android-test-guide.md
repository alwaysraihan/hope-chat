# HopeChat 2.0: Android setup and test guide (Windows)

**Start with `docs/android-final-guide.md`** (December 25): merge, call tests and release APK. Where the two differ, that one is right.

The first Android build of 2.0 is on the branch `android/2.0-fixes`. **That branch started from an older `main`**: it does not have
the encrypted files and calls, the call fixes, the speed work or the new sign-in screen. So first bring `main` into it (step 0).
The encryption code in Kotlin and Java has not been compiled on Android yet.

## 0. Bring the branch up to date

**Push your own work first**, so nothing is lost, then merge. One command at a time:

```bash
git checkout android/2.0-fixes
git status
git add <your changed files>
git commit -m "wip: android fixes"
git pull
git push origin android/2.0-fixes
git fetch origin
git merge origin/main
```

Look at `git status` before adding: never add `.env`, keystores or build output. Skip add and commit if it is clean.

There is one conflict, in `android/app/src/main/java/com/hopechat/CrossAppAuthPackage.kt`: both sides add a module to the same list.
**Keep both modules**, then `git add` the file and `git commit`. Run `npm install` and make a clean build.

## 1. Set up

| Need | Version |
|---|---|
| Node | 22.11 or newer |
| JDK | 17 (`JAVA_HOME` set) |
| Android SDK | Platform 36, Build-Tools 36.0.0 |
| NDK | 27.1.12297006 (Android Studio > SDK Manager > SDK Tools > Show package details) |
| CMake | the one SDK Manager offers |

- Set `ANDROID_HOME` to `C:\Users\<you>\AppData\Local\Android\Sdk` and add `platform-tools` to `Path`.
- Clone to a **short path** such as `C:\dev\hope-chat`. Long paths break native builds on Windows. Also run `git config --global core.longpaths true`.
- Create your `.env` from the example: `copy .env.example .env`. Leave the values as they are; they already point to the live
  servers. No secret or key is needed, and an older `.env` also works (the app ignores the removed `LIVEKIT_API_KEY`,
  `LIVEKIT_API_SECRET` and `LIVEKIT_ISSUER_SECRET`; delete them). After changing `.env`, run `npx react-native start --reset-cache`.
- **Emulator:** Android Studio > Device Manager > a Pixel with a **Google Play** system image (API 34 or newer), x86_64. Without
  Google Play no notification arrives. Make two emulators to chat between two accounts.

| On two emulators | Needs a real phone |
|---|---|
| Build, sign-in, chats, groups, stories, bookings, Chithi, Hope sheet | Sound and picture quality in calls, Bluetooth, speaker and earpiece |
| Status bar icons, light and dark, Bangla, large text, keyboard, back gesture | Ringing on a locked phone, battery saving, Xiaomi, Oppo, Vivo and Samsung limits |
| Notifications, on a Google Play image and with both accounts signed in | Notifications after a night with the app closed |
| Calls: ring, accept, decline, hang up, call again at once | Camera face unlock |
| Fingerprint: Extended controls (...) > Fingerprint > Touch sensor, after adding one in the emulator's Settings | How hard to shake, how smooth scrolling feels |
| Shake: Extended controls > Virtual sensors > Move, drag quickly left and right | Real camera photos and videos, long recordings |

- **Real phone, before release:** calls (sound, ringing on the lock screen), the camera and notifications with the app closed.
  An emulator only shows that they start.

## 2. Install and run

Run these one at a time in the project folder:

```bash
git checkout android/2.0-fixes
git pull
npm install
npx react-native start
```

`npm install` also applies the files in `patches/`; it must end without a patch error. Then, in a second terminal with the emulator running or the phone connected (`adb devices` shows it):

```bash
npm run android
```

To make an APK instead: `npm run android:apk:debug`. The file is `android\app\build\outputs\apk\debug\app-debug.apk`. A debug APK still needs `npx react-native start` running, and `adb reverse tcp:8081 tcp:8081`.

If the build fails: run `cd android` then `gradlew.bat clean`, delete `android\app\.cxx`, and build again. Uninstall any Play Store copy of HopeChat first, because the signatures differ.

## 3. Test

Use two accounts on two phones, both on this version. Write pass or fail, phone model and Android version for each.

**Notifications (most important).** Close the receiving phone's app first.
- [ ] 1:1 text, Bangla text, emoji: the banner shows the **real words**, not "New message"
- [ ] Photo, video, voice, location, sticker: a clear label, never a link or code
- [ ] Group message: group name, sender and the real words. Also the very first message after joining a group
- [ ] Five quick messages: all readable. Open the chat: **every message is readable there too**, none says it can't be opened
- [ ] Same checks with the phone locked, after a restart, and with the app force-stopped (Android delivers nothing after Force stop until the app is opened; that is normal)
- [ ] Muted chat: no sound. Locked or hidden chat: only "New message", no name
- [ ] Settings > Notifications & sounds > Show message previews off: "New message" only
- [ ] Reply, Mark as read and Mute from the banner
- [ ] Tapping the banner opens the right chat

**Story camera (new).**
- [ ] First use asks for camera and microphone; refusing shows a button to allow it
- [ ] Photo, video with sound, switch camera, flash, 3 and 10 second timer
- [ ] Text story, then close it: the camera fills the screen again
- [ ] Post a story, view it, reply, react; My Story + button; swipe between people

**Status bar icons (clock, battery) on every screen.** White screen = dark icons, dark screen = white icons.
Before: leaving a Chithi screen turned the icons white on white screens, and call screens never set a colour.
Now only `src/ui/ScreenBars.tsx` sets it: `<ScreenBars icons="light" />` on a dark screen, nothing on a normal one.
Never add React Native's `<StatusBar>`.
- [ ] Open each screen, then **go back**, and look at the icons both times. Chithi list, a Chithi note and Chithi reply; Create story;
  a story; incoming, audio and video call; booking waiting room; photo and file preview before sending; a chat with a dark theme
- [ ] Do it four times: app light with phone light, app light with **phone dark** (the likely one to fail), app dark with phone light, both dark
- [ ] Open the app from a notification with the app closed; send it to the background and return; change the phone's theme while the app is open
- [ ] Open a sheet and a dialog on a white screen: the icons can still be read
- [ ] Bottom buttons (Back, Home, Recents) follow the same rule. Test with buttons and with gestures
- [ ] Profile covers and full-screen photos: check the icons over a light and a dark picture; note any that can't be read

**Rest of the app.**
- [ ] Sign in, and sign in through the Hopenity app
- [ ] Sign-in screen: signed in to Hopenity on the phone shows "Continue as (name)" as the main button; Hopenity installed but
  signed out shows "Open Hopenity to sign in" and no store button; not installed shows "Install Hopenity"
- [ ] Sign-in screen: the EN / বাংলা switch slides and changes every text; the line under HopeChat stays on two lines
- [ ] Send text, photo, video, file, voice; edit, delete, react, pin
- [ ] **Seen.** Settings > Read receipts is on for both accounts (it is by default). Both in the same chat: the tick under your
  message turns into the other person's small photo within about a second. Other person on the chat list: it stays a tick until
  they open the chat. With read receipts off on either side, it stays a tick
- [ ] Audio and video call: ringing with the app closed, accept, decline, screen locked
- [ ] **Sound in both directions**, in audio and video calls: also check that the phone that *answered* is heard. Mute and
  unmute, speaker and earpiece, Bluetooth
- [ ] **Call again at once:** hang up, cancel or decline, then call the same person within 5 seconds: the other phone rings
- [ ] Hang up from each side: both screens close and the chat shows one call card with the right length
- [ ] **Speed:** scroll the chat list and a long chat, open and close the attach menu, send ten messages quickly: no stutter,
  and the lists don't jump
- [ ] Call from the chat header, a profile, Group info and the long-press menu: the other phone rings and both hear each other
- [ ] Add a third person during a 1:1 call; join a group call already running
- [ ] **Encryption (two phones, both on this version; the backend with encrypted uploads must be live).** New Android code:
  `HopeChatSecureModule.kt` and `HopeChatFileCrypto.java`. The Kotlin has never been compiled.
  - Update over the store version: still signed in, old messages still readable. Close and reopen: still readable
  - Photo, video, voice, file: opens on the other phone, saves, forwards. A location-tagged photo arrives without its location
  - Conversation settings says "Messages and files are end-to-end encrypted"
  - Audio, video and group call: both hear and see each other, and "End-to-end encrypted" shows within a few seconds
  - Same call with a phone on the store version: the call works, and the label does not show
  - During an encrypted call, add someone on the store version: the call goes on for everyone, and the label goes away
  - Edit a message in an encrypted chat: the other phone shows the new text, in the chat and in the chat list
  - With the chat closed, a new encrypted message shows its real text in the chat list and in the notification, and counts as unread
  - `HopeChatCurve.java` (Android 13+ only) and `stretch` in `HopeChatSecureModule.kt` compile; also send the first message on an Android 12 or older phone, where the slower JavaScript version is used
  - Settings → Message backup: set a backup password, copy the backup code, sign out, sign in on another phone: the password opens the earlier messages, and so does the code
  - Sign out and sign in again on the same phone: earlier messages come back, and the next message a friend sends (one-to-one and group) opens
  - Without a passphrase, the sign-out sheet warns that some encrypted messages will be lost
  - Reinstall on one phone, wait a minute, then send from the other: "security code changed" shows in the chat
- [ ] **Leaving a call.** Back from an audio and a video call: the pink bar sits above the header (never over it) on the chat list and in a chat; mute, end and "Tap to return" work; with the keyboard open the chat still fits
- [ ] **Back from a chat** returns to the chat list you left (same scroll position), not a new copy of it
- [ ] Booking: scroll the list to load more, search, open a person, profile photo and cover
- [ ] Chithi: write, reply anonymously and with your name, Sent list, open the original from an answered one
- [ ] Hope AI button: opens the "Coming soon" sheet; Comments, Messages, Orders and Bookings each show one example. They are examples only: Hope is not live
- [ ] HopeChat updates: each button opens the right screen; Hopenity links open the Hopenity app
- [ ] Word effects: send "Congratulations": the pieces rise over the whole chat on both phones, also with the keyboard open
- [ ] Group: change its name, photo or theme: the person who did it sees that line too, never "Sent before you signed in"
- [ ] **Chat lock with face or fingerprint (real phone).** New Android code, never built: `HopeChatBiometricModule.kt`.
  - Face saved with the normal front camera and no fingerprint: a locked chat's lock settings show "Face or fingerprint" and it
    turns on after one scan. Leave the chat, open it again: your face opens it; "Use passcode" goes to the keypad
  - Face **and** fingerprint saved: either one opens it. A lock that used a fingerprint before the update still opens with it
  - Nothing saved, or a phone that keeps face unlock for its lock screen only: the switch is off and says to add a fingerprint
  - Hidden chats settings: camera face unlock alone is not accepted, a fingerprint is
- [ ] **Press and hold a chat** in the chat list: a sheet opens with Pin, Mute, Search (or Read), Archive, View profile, Lock, Hide and Delete;
  groups also have Leave. A muted chat shows a bell in the list. Turn the internet off and mute: it goes back and says so
- [ ] **Forgot passcode** (chat lock) and **Forgot secret code** (hidden chats): ask for the Hopenity email or phone and password. The signed-in
  account's login removes the lock and keeps every message; another account's login is refused
- [ ] **Hidden chats (real phone):** hide a chat, set a secret code, shake on Chats to see it, shake again to hide it. Settings > Hidden chats >
  "How hard to shake": Gentle, Medium and Firm must feel different (this choice exists on Android only). Opening from settings asks for the code
- [ ] Themes, wallpapers, dark mode, Bangla, large text
- [ ] Back button and back gesture on every sheet and full-screen page; keyboard never covers the text box

## 4. Prompt for Claude Code

```text
You are working on HopeChat (React Native 0.89) on Windows, branch android/2.0-fixes. Read docs/android-test-guide.md first.

1. Do step 0 of the guide: merge origin/main into android/2.0-fixes and keep both modules in the one conflict. Then npm install
   and a clean Android debug build. The encryption code (HopeChatSecureModule.kt, HopeChatFileCrypto.java, HopeChatCurve.java)
   has never been compiled on Android, so expect errors there. Fix the cause with the smallest change. Don't change the React
   Native version and don't break iOS: put package fixes in patches/ with patch-package.
   Before the merge, commit and push my own work on android/2.0-fixes (show me the file list first; never .env or keystores).
2. Run it on the emulator (or connected phone) and go through section 3 with me, starting with Notifications, then Status bar icons: take an adb screenshot of every
   screen, and again after going back, in light and dark, and look at each one. Do yourself what
   you can with adb (install, screenshots, logcat); ask me to sign in, and never ask for my password. Mark what needs a real
   phone as "not tested", never as passed. For notification
   problems read src/services/notifications/decryptNotificationBody.ts and messageNotification.ts.
3. For each failure: find the cause, fix it, and add a test where one is possible. Run npx jest and npx tsc --noEmit
   (53 type errors are already there; don't add any).

Rules: never print, commit or share .env or signing passwords. Never log message text or encryption keys. Don't rename or
remove anything the current public app version uses. Stay on android/2.0-fixes and never push to main. End with
a short table: check, pass, fail or not tested, fix, emulator or phone model. Commit on your branch; push only when I say so.
```
