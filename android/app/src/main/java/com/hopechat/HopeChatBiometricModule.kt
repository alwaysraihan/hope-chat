package com.hopechat

import androidx.biometric.BiometricManager
import androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.UiThreadUtil
import com.facebook.react.module.annotations.ReactModule

/**
 * The phone's own face or fingerprint window, for chat lock only (a screen lock, not encryption).
 *
 * react-native-keychain accepts "strong" (class 3) biometrics only, which leaves out face unlock with
 * a normal front camera. BIOMETRIC_WEAK (class 2) accepts both. It cannot protect a key, so nothing
 * secret may ever depend on it: hidden chats and encryption keys stay with the keychain.
 *
 * Class 1 ("convenience") face unlock is not offered to any app by Android: canAuthenticate says no.
 */
@ReactModule(name = HopeChatBiometricModule.NAME)
class HopeChatBiometricModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  /** True when a face or fingerprint that apps may use is saved on this phone. */
  @ReactMethod
  fun isAvailable(promise: Promise) {
    try {
      promise.resolve(
        BiometricManager.from(reactContext).canAuthenticate(BIOMETRIC_WEAK) ==
          BiometricManager.BIOMETRIC_SUCCESS,
      )
    } catch (e: Exception) {
      promise.resolve(false)
    }
  }

  /** Resolves true only for a match. Cancelled, failed or impossible is false, never an error. */
  @ReactMethod
  fun authenticate(title: String, cancel: String, promise: Promise) {
    UiThreadUtil.runOnUiThread {
      try {
        val activity = reactContext.currentActivity as? FragmentActivity
        // After onSaveInstanceState the window cannot open and no callback would ever come.
        if (activity == null || activity.isFinishing || activity.supportFragmentManager.isStateSaved) {
          promise.resolve(false)
          return@runOnUiThread
        }
        var answered = false
        fun answer(ok: Boolean) {
          if (answered) return
          answered = true
          promise.resolve(ok)
        }
        val prompt = BiometricPrompt(
          activity,
          ContextCompat.getMainExecutor(activity),
          object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) = answer(true)

            // Cancel, timeout or lockout. A single wrong try (onAuthenticationFailed) keeps the window open.
            override fun onAuthenticationError(errorCode: Int, errString: CharSequence) = answer(false)
          },
        )
        prompt.authenticate(
          BiometricPrompt.PromptInfo.Builder()
            .setTitle(title)
            .setNegativeButtonText(cancel)
            .setAllowedAuthenticators(BIOMETRIC_WEAK)
            // A recognised face opens the chat at once, without an extra "Confirm" tap.
            .setConfirmationRequired(false)
            .build(),
        )
      } catch (e: Exception) {
        promise.resolve(false)
      }
    }
  }

  companion object {
    const val NAME = "HopeChatBiometric"
  }
}
