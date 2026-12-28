package com.hopechat

import android.app.KeyguardManager
import android.app.PictureInPictureParams
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.WindowManager
import androidx.annotation.RequiresApi
import com.facebook.react.ReactActivity
import com.facebook.react.ReactApplication
import com.facebook.react.ReactActivityDelegate
import com.facebook.react.defaults.DefaultReactActivityDelegate
import com.swmansion.rnscreens.fragment.restoration.RNScreensFragmentFactory
import com.zoontek.rnbootsplash.RNBootSplash

class MainActivity : ReactActivity() {

  override fun getMainComponentName(): String = "hopeChat"

  override fun createReactActivityDelegate(): ReactActivityDelegate =
      DefaultReactActivityDelegate(this, mainComponentName)

  override fun onCreate(savedInstanceState: Bundle?) {
    supportFragmentManager.fragmentFactory = RNScreensFragmentFactory()
    allowShowOnLockScreenForCalls()
    RNBootSplash.init(this, R.style.BootTheme)
    super.onCreate(savedInstanceState)
    answerCallFrom(intent)
    maybeRequestDismissKeyguard()
  }

  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    setIntent(intent)
    answerCallFrom(intent)
    maybeRequestDismissKeyguard()
  }

  companion object {
    /** A video call with someone in it is running. Set from JavaScript (callWindow.ts). */
    @Volatile var callWindowEnabled = false
  }

  @RequiresApi(Build.VERSION_CODES.O)
  private fun callWindowParams(): PictureInPictureParams {
    val params = PictureInPictureParams.Builder().setAspectRatio(Rational(9, 16))
    // Android 12 and later shrink the app by themselves on the way home, also with the swipe.
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) params.setAutoEnterEnabled(callWindowEnabled)
    return params.build()
  }

  private fun hasCallWindow() =
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
          packageManager.hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE)

  fun applyCallWindow() {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !hasCallWindow()) return
    try {
      setPictureInPictureParams(callWindowParams())
      // The call ended in the small window: nothing left to show there.
      if (!callWindowEnabled && isInPictureInPictureMode) moveTaskToBack(true)
    } catch (_: Exception) {
      /* a phone that refuses the window keeps the call, without it */
    }
  }

  override fun onUserLeaveHint() {
    super.onUserLeaveHint()
    if (!callWindowEnabled) return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) return
    if (!hasCallWindow()) return
    try {
      enterPictureInPictureMode(callWindowParams())
    } catch (_: Exception) {
      /* switched off by the person in the phone's settings */
    }
  }

  @RequiresApi(Build.VERSION_CODES.O)
  override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
    super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
    (application as ReactApplication).reactHost?.currentReactContext
        ?.emitDeviceEvent("hopechat:call_window_v1", isInPictureInPictureMode)
  }

  override fun onResume() {
    super.onResume()
    maybeRequestDismissKeyguard()
  }

  /** Answer on the call notification. JavaScript joins the call as soon as it can. */
  private fun answerCallFrom(intent: Intent?) {
    if (intent?.action != HopeChatIncomingCall.ACTION_ANSWER) return
    // Once only: Android hands the same intent back when it recreates the activity.
    intent.action = Intent.ACTION_MAIN
    if ((intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return
    if (HopeChatIncomingCall.answer(this)) {
      // An app that is already open gets no "became active" to check on.
      (application as ReactApplication).reactHost?.currentReactContext
        ?.emitDeviceEvent("hopechat:native_call_answered_v1", null)
    }
  }

  /**
   * Lets the React incoming-call UI draw over the lock screen (WhatsApp-style), including when the
   * full-screen notification launches the activity.
   */
  private fun allowShowOnLockScreenForCalls() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
      setShowWhenLocked(true)
      setTurnScreenOn(true)
    } else {
      @Suppress("DEPRECATION")
      window.addFlags(
          WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
              WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON)
    }
  }

  /**
   * Dismisses the keyguard (lock screen PIN/pattern overlay) so the call UI is fully interactive
   * without requiring the user to unlock first. Only effective on API 26+ when keyguard is locked.
   */
  private fun maybeRequestDismissKeyguard() {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val km = getSystemService(KEYGUARD_SERVICE) as? KeyguardManager ?: return
      if (km.isKeyguardLocked) {
        km.requestDismissKeyguard(this, null)
      }
    }
  }
}
