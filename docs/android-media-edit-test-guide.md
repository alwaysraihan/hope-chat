# Android: build and test "edit before send" and video compression

Covers commits `a8c74a3` (packages) and `936fe3d` (feature) on `hopechat2/required-updates`.
iOS was tested on the simulator (22 Dec 2026). Android has not been built yet: this Mac has
no Android SDK, and installing one needs about 10 GB of free disk.

## What should work on Android

| Feature | Package | Android notes |
| --- | --- | --- |
| Photo Edit (draw, text, stickers, filters) | `@baronha/react-native-photo-editor` 1.1.6 | No crop inside this editor on Android; use the separate Crop button. |
| Photo Crop / rotate | `react-native-image-crop-picker` 0.52.0 (uCrop) | Patched provider authority `${applicationId}.imagepicker-provider` so it can't clash with another `.provider`. |
| Video Trim | `react-native-video-trim` 8.3.5 | Pulls `ffmpeg-kit-min` from Maven Central. |
| Video compression | `react-native-compressor` 2.0.6 | Hardware encoder (MediaCodec). Needs `react-native-nitro-modules` (already 0.37.2). |

Same versions and patches as Hopenity, whose Android app builds with them (new architecture,
Hermes, minSdk 24). Nothing extra is needed in `android/` — no repositories, permissions or
Gradle properties.

## 1. Set up (once)

1. Install Android Studio, then from its SDK Manager: Android SDK Platform 36, Build-Tools 36,
   Platform-Tools, Emulator, and one system image (Google APIs, arm64-v8a, API 35 or 36).
2. Make an emulator (Device Manager → Pixel 8, the image above). Free disk first: the SDK,
   image and Gradle caches take about 10 GB.
3. `export ANDROID_HOME=$HOME/Library/Android/sdk` and add `$ANDROID_HOME/platform-tools` to `PATH`.

## 2. Build and run

```bash
cd ~/Documents/GitHub/hope-chat
npm install            # runs patch-package: both media patches must print ✔
npx react-native run-android --mode release
```

If the build fails:
- `Could not find com.github.yalantis:ucrop` → add `maven { url 'https://jitpack.io' }` to
  `allprojects.repositories` in `android/build.gradle`.
- `Duplicate class` / `manifest merger failed ... provider` → the crop picker patch didn't
  apply; rerun `npx patch-package`.
- Kotlin version errors from the photo editor → it reads `kotlinVersion` (2.1.20) from
  `android/build.gradle`; keep that defined.

## 3. Put test videos on the device

```bash
adb push big-1080p-90s.mov /sdcard/Movies/
adb push small-720p-6s.mp4 /sdcard/Movies/
adb shell am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file:///sdcard/Movies/big-1080p-90s.mov
```

Test clips used on iOS (make them with ffmpeg):
- `big-1080p-90s.mov`: 1920x1080, 90 s, 8 Mbps, about 91 MB, with a GPS tag.
- `small-720p-6s.mp4`: 1280x720, 6 s, about 1.5 MB.
- `long-fits-15min.mp4`: 1080p, 15 min, about 34 MB (too long to compress, but already fits).
- `long-big-15min.mp4`: 1080p, 15 min, about 110 MB (should be refused).

## 4. Checklist (same as iOS)

Use a test chat and unsend everything afterwards.

| # | Step | Expected |
| --- | --- | --- |
| 1 | Attach → Photos → pick a photo | Preview shows Crop, Edit, Delete. |
| 2 | Crop → rotate → Done | Preview shows the rotated photo. |
| 3 | Edit → draw a line → Done (pink button) | Preview shows the drawing. |
| 4 | Edit → back / close without changes | Photo unchanged, no crash. |
| 5 | Pick the 90 s video | Accepted (no "over 50 MB" refusal). Preview shows Trim. |
| 6 | Trim to about 20 s → Done | Preview keeps the trimmed clip. |
| 7 | Send it | Ring goes to about 60% while compressing, then uploads. Video plays. |
| 8 | Pull the sent file and check it | 1280x720, H.264, about 9–10 MB, no `location` tag (see below). |
| 9 | Send the 6 s 720p clip | Sent as it is (no compression pause). |
| 10 | Send the 90 s video and tap X on the ring while compressing | Bubble disappears, nothing uploaded. |
| 11 | Send `long-fits-15min.mp4` | Sent as it is. |
| 12 | Send `long-big-15min.mp4` | "That video is too long to send. Videos can be up to 50 MB, about 13 minutes." |
| 13 | Pick photo + video + caption, send | All bubbles appear at once, each with a ring and X; they upload in order, caption after. |
| 13a | Send 3 videos at once and watch the rings | While the first uploads, the second's ring already moves (compressing); the third stays at 0% until the first is done. |
| 13b | While several upload, tap X on one still waiting | That bubble disappears at once; the rest carry on. |
| 13c | Look at an uploading video bubble | Only the ring and X show (no play button under it); play appears after upload. |
| 13d | Preview: tap the caption field | Caption bar sits right above the keyboard, header stays visible, nothing under the gesture bar or status bar. |
| 13e | Photo Edit → Text tool → type | Keyboard doesn't cover the text being typed; Done stays reachable. |
| 14 | Camera → record a 1080p clip → send | Compressed to 720p before upload. |
| 15 | Watch for lag while compressing | Chat scrolls smoothly; the phone shouldn't freeze. |

Check the compressed output (step 8) from the app's cache:

```bash
adb shell run-as com.hopechat ls -t cache | head
adb shell run-as com.hopechat cat cache/<file>.mp4 > out.mp4
ffprobe -v error -show_entries stream=codec_name,width,height:format_tags=location out.mp4
```

## 5. Known gaps

- On Android, a `content://` video (rare; the picker normally hands over a file copy) is not
  compressed: it goes as it is if it's under 50 MB, otherwise it's refused.
- The server still re-encodes chat videos until the backend branch
  `hopechat2/video-strip-metadata` (send as is, 50 MB cap, GPS strip) is deployed.
