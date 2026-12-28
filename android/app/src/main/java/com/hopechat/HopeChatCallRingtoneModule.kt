package com.hopechat

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.SoundPool
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.view.WindowManager
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import java.util.concurrent.atomic.AtomicReference

@ReactModule(name = HopeChatCallRingtoneModule.NAME)
class HopeChatCallRingtoneModule(private val reactContext: ReactApplicationContext) :
  ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = NAME

  private var ringbackPlayer: MediaPlayer? = null

  private var soundPool: SoundPool? = null
  private val uiSoundIds = HashMap<String, Int>()
  private val loadedUiSounds = HashSet<Int>()

  private val mainHandler = Handler(Looper.getMainLooper())

  companion object {
    const val NAME = "HopeChatCallRingtone"
    private val pendingAutoAcceptJson = AtomicReference<String?>(null)
    private val pendingRejectJson     = AtomicReference<String?>(null)

    fun keepPendingAnswer(json: String) = pendingAutoAcceptJson.set(json)
    fun keepPendingReject(json: String) = pendingRejectJson.set(json)

    /** Answered, but the caller hung up before the app had opened. */
    fun dropPendingAnswer(room: String) {
      val json = pendingAutoAcceptJson.get() ?: return
      if (json.contains(room)) pendingAutoAcceptJson.compareAndSet(json, null)
    }
  }

  @ReactMethod fun consumePendingAutoAcceptData(promise: Promise) { promise.resolve(pendingAutoAcceptJson.getAndSet(null)) }

  /**
   * Hold the screen on for the duration of a video call.
   *
   * Uses FLAG_KEEP_SCREEN_ON on the activity window — the same mechanism every
   * video app uses. Done here rather than through react-native-keep-awake
   * because that package is unmaintained, its JS wrapper fails silently when the
   * module does not resolve, and a video call that lets the screen sleep is not
   * something that should depend on a third-party binding.
   *
   * The flag is tied to the window, so it is released automatically if the
   * activity is destroyed — a crashed call screen cannot leave the screen
   * pinned on.
   */
  @ReactMethod
  fun setKeepScreenOn(on: Boolean) {
    val activity = reactContext.currentActivity ?: return
    // Window flags must be touched on the UI thread.
    activity.runOnUiThread {
      try {
        if (on) {
          activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
          activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
      } catch (_: Exception) {
        /* never let a screen-wake preference crash a live call */
      }
    }
  }

  @ReactMethod fun setPendingRejectData(json: String) { pendingRejectJson.set(json) }
  @ReactMethod fun consumePendingRejectData(promise: Promise) { promise.resolve(pendingRejectJson.getAndSet(null)) }

  private fun releasePlayer(player: MediaPlayer?) {
    try {
      player?.stop()
    } catch (_: Exception) {
      /* noop */
    }
    try {
      player?.release()
    } catch (_: Exception) {
      /* noop */
    }
  }

  /** Rings for a call push that JavaScript got. Resolves false when the call is over or not for here. */
  @ReactMethod
  fun showIncomingCall(json: String, promise: Promise) {
    mainHandler.post { promise.resolve(HopeChatIncomingCall.ring(reactContext, json)) }
  }

  /** The call ringing now, if the app opened while it rings. */
  @ReactMethod
  fun getRingingCall(promise: Promise) {
    mainHandler.post { promise.resolve(HopeChatIncomingCall.ringingJson()) }
  }

  @ReactMethod
  fun hideIncomingCallNotification() {
    mainHandler.post { HopeChatIncomingCall.hideNotification(reactContext) }
  }

  @ReactMethod
  fun cancelIncomingCall(room: String, sentAt: Double, handledElsewhere: Boolean) {
    mainHandler.post {
      HopeChatIncomingCall.cancel(reactContext, room, sentAt.toLong(), handledElsewhere)
    }
  }

  /** Empty when no call is running. */
  @ReactMethod
  fun setActiveCallRoom(room: String) {
    HopeChatIncomingCall.activeRoom = room.ifEmpty { null }
  }

  private fun stopOutgoingRingbackOnMainSync() {
    releasePlayer(ringbackPlayer)
    ringbackPlayer = null
  }

  private fun audioManager(): AudioManager? =
    reactContext.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

  private val routeTypes =
    mapOf(
      "speaker" to listOf(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER),
      "earpiece" to listOf(AudioDeviceInfo.TYPE_BUILTIN_EARPIECE),
      "wired" to
        listOf(
          AudioDeviceInfo.TYPE_WIRED_HEADSET,
          AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
          AudioDeviceInfo.TYPE_USB_HEADSET,
          AudioDeviceInfo.TYPE_USB_DEVICE,
        ),
      "bluetooth" to
        listOf(
          AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
          AudioDeviceInfo.TYPE_BLE_HEADSET,
          AudioDeviceInfo.TYPE_BLE_SPEAKER,
          AudioDeviceInfo.TYPE_HEARING_AID,
        ),
    )

  /** Where the call's sound really goes now: speaker, earpiece, wired or bluetooth. Null when Android does not say. */
  @ReactMethod
  fun getCallAudioRoute(promise: Promise) {
    val route =
      try {
        val am = audioManager()
        if (am == null) {
          null
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
          val type = am.communicationDevice?.type
          routeTypes.entries.firstOrNull { type != null && it.value.contains(type) }?.key
        } else {
          @Suppress("DEPRECATION")
          when {
            am.isBluetoothScoOn -> "bluetooth"
            am.isSpeakerphoneOn -> "speaker"
            am.isWiredHeadsetOn -> "wired"
            else -> "earpiece"
          }
        }
      } catch (_: Exception) {
        null
      }
    promise.resolve(route)
  }

  /** Android 12 and later: the one switch that is not just a request. An empty route gives it back when the call is over. */
  @ReactMethod
  fun setCallAudioRoute(route: String) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return
    mainHandler.post {
      try {
        val am = audioManager() ?: return@post
        if (route.isEmpty()) {
          am.clearCommunicationDevice()
          return@post
        }
        val types = routeTypes[route] ?: return@post
        val device = am.availableCommunicationDevices.firstOrNull { types.contains(it.type) } ?: return@post
        if (am.communicationDevice?.id != device.id) am.setCommunicationDevice(device)
      } catch (_: Exception) {
        /* the older switch has been tried already */
      }
    }
  }

  /** While a video call is running, leaving the app shrinks it into a small window with their picture. */
  @ReactMethod
  fun setCallWindowEnabled(on: Boolean) {
    MainActivity.callWindowEnabled = on
    val activity = reactContext.currentActivity as? MainActivity ?: return
    activity.runOnUiThread { activity.applyCallWindow() }
  }

  /** Attributes have to be set before prepare, so they go through `MediaPlayer.create`. */
  private fun startLoop(resId: Int, usage: Int): MediaPlayer? =
    try {
      val attributes =
        AudioAttributes
          .Builder()
          .setUsage(usage)
          .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
          .build()
      val sessionId = audioManager()?.generateAudioSessionId() ?: 0
      MediaPlayer.create(reactContext, resId, attributes, sessionId)?.apply {
        isLooping = true
        start()
      }
    } catch (_: Exception) {
      null
    }

  @ReactMethod
  fun startIncomingRingtone() {
    mainHandler.post {
      stopOutgoingRingbackOnMainSync()
      HopeChatRinger.start(reactContext, vibrate = false)
    }
  }

  @ReactMethod
  fun stopIncomingRingtone() {
    mainHandler.post {
      HopeChatIncomingCall.stop(reactContext)
      stopOutgoingRingbackOnMainSync()
    }
  }

  @ReactMethod
  fun startOutgoingRingback() {
    mainHandler.post {
      stopOutgoingRingbackOnMainSync()
      HopeChatRinger.stop(reactContext)
      // Signalling usage follows the call's earpiece / speaker route.
      ringbackPlayer =
        startLoop(R.raw.hc_ringback, AudioAttributes.USAGE_VOICE_COMMUNICATION_SIGNALLING)
    }
  }

  @ReactMethod
  fun stopOutgoingRingback() {
    mainHandler.post { stopOutgoingRingbackOnMainSync() }
  }

  /** Short in-app sounds; only when the ringer is on. */
  @ReactMethod
  fun playUiSound(name: String) {
    mainHandler.post uiWork@{
      if (audioManager()?.ringerMode != AudioManager.RINGER_MODE_NORMAL) return@uiWork
      val resId =
        when (name) {
          "sent" -> R.raw.hc_sent
          else -> return@uiWork
        }
      try {
        val pool = soundPool ?: createSoundPool().also { soundPool = it }
        val id = uiSoundIds[name]
        if (id == null) {
          // Loading is asynchronous: the listener plays it once it is ready.
          uiSoundIds[name] = pool.load(reactContext, resId, 1)
        } else if (loadedUiSounds.contains(id)) {
          pool.play(id, 1f, 1f, 1, 0, 1f)
        }
      } catch (_: Exception) {
        /* a missing sound must never break sending */
      }
    }
  }

  private fun createSoundPool(): SoundPool {
    val pool =
      SoundPool
        .Builder()
        .setMaxStreams(2)
        .setAudioAttributes(
          AudioAttributes
            .Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build(),
        ).build()
    pool.setOnLoadCompleteListener { loaded, sampleId, status ->
      if (status == 0) {
        mainHandler.post {
          loadedUiSounds.add(sampleId)
          loaded.play(sampleId, 1f, 1f, 1, 0, 1f)
        }
      }
    }
    return pool
  }
}
