package com.hopechat

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.os.Build
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator

/**
 * The one incoming ringtone of the process: the phone's own. A push can start it before React Native is running, and
 * the ring screen then finds it already playing. Main thread only.
 */
object HopeChatRinger {
  private var player: MediaPlayer? = null
  private var focus: AudioFocusRequest? = null
  private var vibrating = false

  /** [vibrate] is for a ring with no screen yet: the ring screen vibrates by itself. */
  fun start(context: Context, vibrate: Boolean) {
    val app = context.applicationContext
    val mode = audio(app)?.ringerMode ?: AudioManager.RINGER_MODE_NORMAL
    if (vibrate && !vibrating && mode != AudioManager.RINGER_MODE_SILENT) startVibration(app)
    // Silent and vibrate modes get no sound. Already ringing: never start over.
    if (mode != AudioManager.RINGER_MODE_NORMAL || player != null) return
    val attributes = ringAttributes()
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      // Music pauses while the phone rings and comes back afterwards.
      val request =
        AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
          .setAudioAttributes(attributes)
          .build()
      try {
        audio(app)?.requestAudioFocus(request)
        focus = request
      } catch (_: Exception) {
        /* the ring matters more than the music */
      }
    }
    player =
      try {
        val session = audio(app)?.generateAudioSessionId() ?: 0
        (phoneRingtone(app, attributes, session)
          ?: MediaPlayer.create(app, R.raw.hc_ringtone, attributes, session))?.apply {
          setWakeMode(app, PowerManager.PARTIAL_WAKE_LOCK)
          isLooping = true
          start()
        }
      } catch (_: Exception) {
        null
      }
  }

  fun stop(context: Context) {
    val app = context.applicationContext
    player?.let {
      try {
        it.stop()
      } catch (_: Exception) {
        /* noop */
      }
      try {
        it.release()
      } catch (_: Exception) {
        /* noop */
      }
    }
    player = null
    if (vibrating) {
      vibrating = false
      try {
        vibrator(app)?.cancel()
      } catch (_: Exception) {
        /* noop */
      }
    }
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      focus?.let { audio(app)?.abandonAudioFocusRequest(it) }
    }
    focus = null
  }

  private fun startVibration(app: Context) {
    val pattern = longArrayOf(0, 600, 400, 600, 400, 600, 1000)
    try {
      val vibrator = vibrator(app) ?: return
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        // The ringtone usage is what lets a background app vibrate.
        @Suppress("DEPRECATION")
        vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0), ringAttributes())
      } else {
        @Suppress("DEPRECATION")
        vibrator.vibrate(pattern, 0, ringAttributes())
      }
      vibrating = true
    } catch (_: Exception) {
      /* a phone without a vibrator still rings */
    }
  }

  /** The ringtone chosen in the phone's settings. Null when there is none or it cannot be read: a plain bell rings then. */
  private fun phoneRingtone(app: Context, attributes: AudioAttributes, session: Int): MediaPlayer? =
    try {
      RingtoneManager.getActualDefaultRingtoneUri(app, RingtoneManager.TYPE_RINGTONE)?.let {
        MediaPlayer.create(app, it, null, attributes, session)
      }
    } catch (_: Exception) {
      null
    }

  private fun ringAttributes(): AudioAttributes =
    AudioAttributes.Builder()
      .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
      .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
      .build()

  private fun audio(app: Context) = app.getSystemService(Context.AUDIO_SERVICE) as? AudioManager

  @Suppress("DEPRECATION")
  private fun vibrator(app: Context) = app.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
}
