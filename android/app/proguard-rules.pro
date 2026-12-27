# Add project specific ProGuard rules here.
# By default, the flags in this file are appended to flags specified
# in /usr/local/Cellar/android-sdk/24.3.3/tools/proguard/proguard-android.txt
# You can edit the include path and order by changing the proguardFiles
# directive in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Add any project specific keep options here:

# ── React Native native modules ───────────────────────────────────────────────
# R8 obfuscates class names in release builds, making NativeModules.* undefined.
# Keep all RN module classes and their @ReactMethod-annotated methods.
-keep class com.hopechat.CrossAppAuthModule { *; }
-keep class com.hopechat.CrossAppAuthPackage { *; }
-keep class com.hopechat.HopeChatCallRingtoneModule { *; }
-keep class com.hopechat.HopeChatOverlayPermissionModule { *; }
-keepclassmembers class * extends com.facebook.react.bridge.ReactContextBaseJavaModule {
    @com.facebook.react.bridge.ReactMethod *;
}
-keepnames class * extends com.facebook.react.bridge.ReactContextBaseJavaModule

# ── MMKV ─────────────────────────────────────────────────────────────────────
-keep class com.tencent.mmkv.** { *; }

# ── Android components (activities, services, providers, receivers) ──────────
-keep public class * extends android.app.Activity
-keep public class * extends android.app.Service
-keep public class * extends android.content.ContentProvider
-keep public class * extends android.content.BroadcastReceiver

# ── LiveKit / WebRTC (calls) ──────────────────────────────────────────────────
# JNI and reflection-based bridging to the native WebRTC engine — renaming
# anything here breaks call connect/media silently at runtime, not at build time.
-keep class org.webrtc.** { *; }
-keep class io.livekit.** { *; }
-keep class livekit.** { *; }
-dontwarn org.webrtc.**
-dontwarn io.livekit.**

# ── Firebase Messaging (push notifications) ───────────────────────────────────
-keep class com.google.firebase.** { *; }
-keep class com.google.android.gms.** { *; }
-dontwarn com.google.firebase.**
-dontwarn com.google.android.gms.**

# ── Notifee ────────────────────────────────────────────────────────────────────
-keep class app.notifee.** { *; }

# ── socket.io-client / okhttp (real-time signaling) ────────────────────────────
# socket.io-client parses server payloads via reflection into these; obfuscated
# field/class names desync the client from what the server actually sent.
-keep class io.socket.** { *; }
-keep class okhttp3.** { *; }
-keep class okio.** { *; }
-dontwarn io.socket.**
-dontwarn okhttp3.**
-dontwarn okio.**

# ── react-native-video / ExoPlayer ─────────────────────────────────────────────
-keep class com.google.android.exoplayer2.** { *; }
-dontwarn com.google.android.exoplayer2.**

# ── Gson / JSON models used across the above (reflection-based (de)serialization) ─
-keepattributes Signature
-keepattributes *Annotation*
-keep class com.google.gson.** { *; }
-keepclassmembers,allowobfuscation class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# ── Room (used by WorkManager) ─────────────────────────────────────────────────
# Room builds *_Impl via reflection with its no-arg constructor. Room 2.5's own rule is
# `-keep class * extends RoomDatabase` with no members, which R8 full mode (default in
# AGP 9) no longer reads as keeping the constructor → crash at startup in
# WorkManagerInitializer ("Failed to create an instance of ...WorkDatabase").
-keep class * extends androidx.room.RoomDatabase { <init>(); }

# Same behaviour as the old proguard-android.txt, which AGP 9 removed: shrink, do not optimise.
-dontoptimize

# ── FFmpegKit (com.antonkarpenko, used by react-native-video-trim) ─────────────
# Its AAR ships no consumer rules. The native library calls these back by name over JNI;
# without them R8 strips or renames them and trimming fails in release builds.
-keep class com.antonkarpenko.ffmpegkit.FFmpegKitConfig {
    native <methods>;
    void log(long, int, byte[]);
    void statistics(long, int, float, float, long, double, double, double);
    int safOpen(int);
    int safClose(int);
}
-keep class com.antonkarpenko.ffmpegkit.AbiDetect {
    native <methods>;
}

# react-native-keyboard-controller looks up React Native's StatusBarModule by name and calls it by
# reflection (patches/react-native-keyboard-controller+*.patch relies on setStyle reaching open Modals).
-keep class com.facebook.react.modules.statusbar.StatusBarModule {
    <init>(com.facebook.react.bridge.ReactApplicationContext);
    public *;
}
