# HopeChat 2.0 on Android: final steps (Windows)

Push your work, merge `main`, test calls on real phones, build the release APK. Setup and the full app checklist are in
`docs/android-test-guide.md`. Section 6 has a prompt you can paste into Claude Code.

What nobody has run on Android yet: the new native ringing (`HopeChatIncomingCall.kt`, `HopeChatCallPushReceiver.kt`,
`HopeChatConnectionService.kt`). It rings a closed phone and works with notifications turned off. Test it first.

## 1. Push your own work first

```bash
git checkout android/2.0-fixes
git status
git add <your changed files>
git commit -m "android: my latest work"
git pull
git push origin android/2.0-fixes
```

Never add `.env`, a keystore or build output. If `git status` is clean, skip add and commit.

## 2. Merge main

```bash
git fetch origin
git merge origin/main
```

Four files conflict. This is the right result for each (tried on a copy: all tests passed):

| File | Keep |
|---|---|
| `src/components/hope/HopeSheet.tsx` | **Yours** (button outside the scroll area), but close with `</SheetScrollView>`, not `</ScrollView>` |
| `src/components/message/CustomInputToolbar.tsx` | **Main's** block with `pickQuickReaction`, and your list: `[claimSend, quickReaction, handleSendPress]` |
| `src/screens/BookingScreen.tsx` | **Main's** currency import and `const { colors, isDark } = useAppTheme();`, plus your `useTabBarSpace` import and `const tabBarSpace = useTabBarSpace();`. Drop `convertFromUSD` and `useColors` |
| `src/screens/InboxScreen.tsx` | **Both** imports: `Pressable` and `type LayoutChangeEvent` |

If `CrossAppAuthPackage.kt` also conflicts, keep every module from both sides. Keep `patches/@notifee+react-native+9.1.8.patch`:
without it, Hang up and Reply on a notification do nothing.

```bash
git add src/components/hope/HopeSheet.tsx src/components/message/CustomInputToolbar.tsx src/screens/BookingScreen.tsx src/screens/InboxScreen.tsx
git commit
npm install
npx tsc --noEmit
npx jest
```

`npm install` must end without a patch error. TypeScript shows 52 old errors, no more. Every jest test passes.

## 3. Clean build

NDK `28.2.13676358` (your branch's version), JDK 17. Delete `android\app\.cxx`, then:

```bash
cd android
gradlew.bat clean
cd ..
npm run android
```

## 4. Call test on real phones

Phones: **A** calls, **B** receives, **C** is signed in to the same account as B. At least one Android 13 or newer, and a Samsung, Xiaomi,
Oppo or Vivo if you have one. Do 4a to 4c with voice and with video. Write pass or fail, phone model and Android version.

**4a. B rings and can answer**
- [ ] App open; app in the background; app swiped away; phone locked; phone restarted and app not opened yet
- [ ] Notifications turned **off** for HopeChat, app closed: it still rings
- [ ] Battery saver on, screen off for 15 minutes
- [ ] **Accept on the notification**: opens the call, both hear each other, the ringing stops
- [ ] **Decline on the notification**, app closed: A's call ends within 2 seconds, B's app does not open, one missed-call line in the chat
- [ ] Accept and Decline on the full ring screen
- [ ] No answer: stops after 60 seconds on both sides, B sees one missed call
- [ ] A gives up while B rings: B stops at once

**4b. During and after the call**
- [ ] Hang up on A, then on B: both screens close and the notification goes
- [ ] **Hang up on the notification** with the app in the background: the call ends on both phones and the microphone sign goes. Repeat in a group call
- [ ] **Call again within 2 seconds** after a hang-up, a decline and a cancel: it rings and **keeps ringing**, and is not cut off seconds later
- [ ] Decline on the notification, A calls again at once, B answers: the new call is not cut off
- [ ] Leave the call screen and return from the pink bar and from the notification
- [ ] Speaker, earpiece, Bluetooth, mute, switch camera
- [ ] Microphone permission refused when answering: A stops calling, B can turn it on in Settings
- [ ] A third person calls during a call: a banner shows; Accept switches, Decline keeps the first call
- [ ] A normal SIM call arrives during a HopeChat call
- [ ] Wi-Fi to mobile data during a call: it reconnects

**4c. Same account on B and C**
- [ ] Both ring. Answer on B: **C stops within about 2 seconds** and shows no missed call. The call on B goes on
- [ ] Decline on B: C stops too, and A's call ends
- [ ] A gives up: both stop
- [ ] Repeat with C open, in the background, closed and locked; and with an iPhone as C
- [ ] Group call: answer on B stops C; the others keep ringing

**When something fails**, save the log right after it:

```bash
adb logcat -d > call-log.txt
```

If a Xiaomi, Oppo or Vivo phone does not ring when closed, allow Autostart and set battery to "No restrictions" for HopeChat, then test
again and note both results.

### 4d. Notifications

`HopeChatConversationModule.java` is new and has never been built with the Android SDK. It shows a message like WhatsApp does: the person's photo on the left with the HopeChat icon as a small badge on it (Android 13 and up; older phones keep the photo on the right).

- [ ] Status bar icon is the solid white HopeChat bubble, also for reminders and bookings, in the **release** build too
- [ ] Message from a person: their photo on the left, collapsed and expanded. Group: the group photo
- [ ] One sound per message, not two. Reply, Mark as read and Mute still work, and tapping opens the right chat
- [ ] Location, live location and location request: pin icon, clean words, no emoji and no coordinates
- [ ] A locked or hidden chat shows only "HopeChat / New message"

## 5. Release APK for real phones

The release build is smaller and removes unused code, so it can fail where the debug build works. **Repeat 4a and 4c on it.**

1. The release build needs `my-upload-key.keystore`. It is not in git. If you don't have it, ask Raihan for it privately. Never commit or post it.
2. Build:

```bash
npm run android:apk:release
```

3. Remove the Play Store HopeChat from the phone first (different signature), then install:

```bash
adb install android\app\build\outputs\apk\release\app-release.apk
```

Before removing it, set a backup password in Settings > Message backup, or old encrypted messages cannot be read again.
Don't change the version number and don't upload to the Play Store. Send Raihan the APK and the results.

## 6. Prompt for Claude Code

```text
You are on Windows in the HopeChat repo (React Native 0.89), branch android/2.0-fixes. Read docs/android-final-guide.md and follow it in order.

1. Section 1: show me my changed files, then commit and push them. Never add .env or a keystore.
2. Section 2: merge origin/main and resolve the four conflicts exactly as the table says. Run npm install, npx tsc --noEmit (52 old errors, none new) and npx jest (all pass).
3. Section 3: clean build. The call code in Kotlin has never been compiled here. Fix build errors with the smallest change; package fixes go in patches/.
4. Section 4: go through the call tests with me, one at a time. I hold the phones and sign in; you read adb logcat after each step. For a failure find the cause, fix it, add a test if possible, and repeat that check. Never mark something passed that we did not do.
5. Section 5: build the release APK, install it with adb and repeat 4a and 4c.

Calls between two people always use the same room name. Compare any ring, stop or decline by its server time (ts), never by room name alone. Don't change what the server sends or expects: older app versions still use it.
Never print or commit .env, keystores or passwords. Don't push to main. Commit on this branch and push when I say so.
End with a table: check, phone model and Android version, pass / fail / not tested, fix.
```
