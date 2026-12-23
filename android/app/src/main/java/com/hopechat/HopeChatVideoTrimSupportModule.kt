package com.hopechat

import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule

/**
 * Whether react-native-video-trim's FFmpeg can load here. The FFmpegKit build it uses
 * (com.antonkarpenko, see patches/) covers arm64-v8a, armeabi-v7a and x86_64, so this is true on
 * phones and emulators. Only a 32-bit x86 device has no library: there FFmpegKit would throw an Error
 * on the main thread when Done is tapped and close the app, so the JS side hides Trim instead.
 */
class HopeChatVideoTrimSupportModule(reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "HopeChatVideoTrimSupport"

  override fun getConstants(): Map<String, Any> = mapOf("ffmpegAvailable" to ffmpegAvailable)

  private companion object {
    /** FFmpegKit loads this same library first; loading it again later is a no-op. */
    val ffmpegAvailable: Boolean by lazy {
      try {
        System.loadLibrary("ffmpegkit_abidetect")
        true
      } catch (e: Throwable) {
        false
      }
    }
  }
}
