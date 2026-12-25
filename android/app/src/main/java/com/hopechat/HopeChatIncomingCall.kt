package com.hopechat

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.telecom.DisconnectCause
import android.telecom.PhoneAccount
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telecom.VideoProfile
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.Person
import androidx.core.content.ContextCompat
import androidx.core.graphics.drawable.IconCompat
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

/**
 * Rings for an incoming call while the app is closed or in the background, without waiting for
 * React Native to start.
 *
 * Notifications turned off: Android 13+ hides every notification of the app except one kind, a
 * CallStyle notification posted while the app has a call registered with Telecom
 * (developer.android.com, "Notification runtime permission", exemptions; enforced in
 * NotificationManagerService.isCallNotification). So the ring is first reported to Telecom through
 * [HopeChatConnectionService] and the notification is posted when Telecom says so. Up to Android 12
 * there is no such exemption, but the app may open its ring screen directly while Telecom holds the
 * connection.
 *
 * Telecom only covers the ringing: once answered, LiveKit owns the audio exactly as before.
 * Everything here runs on the main thread.
 */
object HopeChatIncomingCall {
  private const val TAG = "HopeChatIncomingCall"
  /** Same id as INCOMING_CALL_ANDROID_CHANNEL_ID in androidIncomingCallUi.ts. */
  private const val CHANNEL_ID = "incoming_calls_v5"
  private val OLD_CHANNEL_IDS = listOf("incoming_calls_v3", "incoming_calls_v4")
  private const val NOTIFICATION_ID = 0x4843
  private const val RING_MS = 60_000L
  /** A cancel or answer without a server time only covers copies that arrive right after it. */
  private const val UNDATED_MS = 8_000L
  private const val PREFS = "hopechat_incoming_call"

  const val ACTION_ANSWER = "com.hopechat.call.ANSWER"
  const val ACTION_OPEN = "com.hopechat.call.OPEN"
  const val ACTION_DECLINE = "com.hopechat.call.DECLINE"

  private class Ring(val json: String, val data: JSONObject) {
    val room: String = data.optString("liveKitRoom").ifEmpty { data.optString("room") }
    val sentAt: Long = data.optString("ts").toLongOrNull() ?: 0L
    val video: Boolean = data.optString("callKind").contains("video", ignoreCase = true)
    val caller: String =
      data.optString("displayName").ifBlank { data.optString("callerName") }.ifBlank { "HopeChat" }
    val group: String? =
      data.optString("groupName").trim().takeIf {
        it.isNotEmpty() && data.optString("isGroupCall") in setOf("true", "1", "yes")
      }
    val photoUrl: String =
      if (group != null) data.optString("groupPhotoUrl").ifBlank { data.optString("avatarUrl") }
      else data.optString("avatarUrl")
    var photo: Bitmap? = null
    var connection: HopeChatRingConnection? = null
    /** The ring screen is up and took the notification down. */
    var onScreen = false
    val startedAt: Long = System.currentTimeMillis()
  }

  private class Ended(val sentAt: Long, val at: Long)

  private val main = Handler(Looper.getMainLooper())
  private var ring: Ring? = null
  /** Rooms are the same for every call between two people, so each end is remembered with its time. */
  private val ended = HashMap<String, Ended>()

  /** The call this phone is in now, told by JS: a late copy of its invite must not ring. */
  @Volatile var activeRoom: String? = null

  // ── Start ────────────────────────────────────────────────────────────────

  /** True while this call rings here. Safe to call for every copy of the same invite. */
  fun ring(context: Context, json: String): Boolean {
    val app = context.applicationContext
    val next =
      try {
        Ring(json, JSONObject(json))
      } catch (e: Exception) {
        Log.w(TAG, "unreadable call push", e)
        return false
      }
    if (next.room.isEmpty() || next.room == activeRoom || isOver(next)) return false
    ring?.let {
      if (it.room == next.room && next.sentAt <= it.sentAt) return true
      finish(app, it, DisconnectCause.MISSED)
    }
    ring = next
    remember(app, next)
    wakeScreen(app)
    HopeChatRinger.start(app, vibrate = true)
    // With notifications on there is no reason to wait for Telecom.
    if (NotificationManagerCompat.from(app).areNotificationsEnabled()) post(app, next)
    if (!reportToTelecom(app, next)) showWithoutTelecom(app, next)
    // Some phones never call back: show the call anyway.
    main.postDelayed({ makeSureVisible(app, next, last = false) }, 1_200)
    main.postDelayed({ makeSureVisible(app, next, last = true) }, 2_800)
    main.postDelayed({ if (ring === next) finish(app, next, DisconnectCause.MISSED) }, RING_MS)
    loadPhoto(app, next)
    return true
  }

  private fun isOver(r: Ring): Boolean {
    val e = ended[r.room] ?: return false
    return if (r.sentAt > 0 && e.sentAt > 0) r.sentAt <= e.sentAt
    else System.currentTimeMillis() - e.at < UNDATED_MS
  }

  // ── End ──────────────────────────────────────────────────────────────────

  /** `call_cancelled` push: the caller gave up, or another phone of this person took the call. */
  fun cancel(context: Context, room: String, sentAt: Long, handledElsewhere: Boolean) {
    if (room.isEmpty()) return
    ended[room] = Ended(maxOf(sentAt, ended[room]?.sentAt ?: 0L), System.currentTimeMillis())
    if (!handledElsewhere) HopeChatCallRingtoneModule.dropPendingAnswer(room)
    val r = ring ?: return
    if (r.room != room || (sentAt > 0 && r.sentAt > sentAt)) return
    finish(
      context.applicationContext,
      r,
      if (handledElsewhere) DisconnectCause.ANSWERED_ELSEWHERE else DisconnectCause.REMOTE,
    )
  }

  /** JS answered, declined or closed the ring screen. */
  fun stop(context: Context) {
    val r = ring
    if (r != null) finish(context.applicationContext, r, DisconnectCause.LOCAL)
    else HopeChatRinger.stop(context)
  }

  /** The ring screen is showing: it replaces the notification, the ring itself goes on. */
  fun hideNotification(context: Context) {
    ring?.onScreen = true
    manager(context).cancel(NOTIFICATION_ID)
  }

  private fun finish(app: Context, r: Ring, cause: Int) {
    if (ring === r) ring = null
    ended[r.room] = Ended(maxOf(r.sentAt, ended[r.room]?.sentAt ?: 0L), System.currentTimeMillis())
    prefs(app).edit().clear().apply()
    HopeChatRinger.stop(app)
    manager(app).cancel(NOTIFICATION_ID)
    r.connection?.let {
      r.connection = null
      it.close(cause)
    }
  }

  // ── The person's choice ──────────────────────────────────────────────────

  /** MainActivity was opened by Answer. The call comes from our own record, never from the intent. */
  fun answer(context: Context): Boolean {
    val app = context.applicationContext
    val r = ring
    val json = r?.json ?: recall(app) ?: return false
    HopeChatCallRingtoneModule.keepPendingAnswer(json)
    if (r != null) finish(app, r, DisconnectCause.LOCAL)
    else {
      prefs(app).edit().clear().apply()
      manager(app).cancel(NOTIFICATION_ID)
    }
    return true
  }

  fun decline(context: Context) {
    val app = context.applicationContext
    val r = ring
    val json = r?.json ?: recall(app)
    if (json != null) {
      // Before the connection goes: it is what lets a background app start this.
      try {
        app.startService(
          Intent(app, HopeChatCallDeclineService::class.java).putExtra("json", json))
      } catch (e: Exception) {
        Log.w(TAG, "decline waits for the app to open", e)
        HopeChatCallRingtoneModule.keepPendingReject(json)
      }
    }
    if (r != null) finish(app, r, DisconnectCause.REJECTED)
    else manager(app).cancel(NOTIFICATION_ID)
  }

  /** Answered from a headset, watch or car: no notification was tapped, so open the app here. */
  fun answerFromTelecom(context: Context) {
    val app = context.applicationContext
    try {
      app.startActivity(activityIntent(app, ACTION_ANSWER))
    } catch (e: Exception) {
      Log.w(TAG, "could not open the app to answer", e)
    }
  }

  /** The invite ringing now, for an app that opens while it rings. */
  fun ringingJson(): String? = ring?.json

  // ── Telecom ──────────────────────────────────────────────────────────────

  private fun reportToTelecom(app: Context, r: Ring): Boolean {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
    return try {
      val telecom = app.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager ?: return false
      val handle =
        PhoneAccountHandle(ComponentName(app, HopeChatConnectionService::class.java), "hopechat")
      telecom.registerPhoneAccount(
        PhoneAccount.builder(handle, app.getString(R.string.app_name))
          .setCapabilities(PhoneAccount.CAPABILITY_SELF_MANAGED)
          .build())
      val extras = Bundle()
      extras.putParcelable(
        TelecomManager.EXTRA_INCOMING_CALL_ADDRESS,
        Uri.fromParts(PhoneAccount.SCHEME_SIP, "hopechat", null))
      extras.putInt(
        TelecomManager.EXTRA_INCOMING_VIDEO_STATE,
        if (r.video) VideoProfile.STATE_BIDIRECTIONAL else VideoProfile.STATE_AUDIO_ONLY)
      telecom.addNewIncomingCall(handle, extras)
      true
    } catch (e: Exception) {
      Log.w(TAG, "Telecom refused the call", e)
      false
    }
  }

  /** Telecom asks for the connection. Null when the call ended in the meantime. */
  fun connect(context: Context): HopeChatRingConnection? {
    val r = ring ?: return null
    val connection = HopeChatRingConnection(context.applicationContext, r.group ?: r.caller, r.video)
    r.connection = connection
    return connection
  }

  /** From here the notification is allowed even with notifications off. */
  fun onTelecomReady(context: Context, connection: HopeChatRingConnection) {
    val r = ring ?: return
    if (r.connection !== connection || r.onScreen) return
    val app = context.applicationContext
    post(app, r)
    if (!canShowWhileBlocked(app)) openRingScreen(app)
  }

  fun onTelecomFailed(context: Context) {
    val r = ring ?: return
    showWithoutTelecom(context.applicationContext, r)
  }

  private fun showWithoutTelecom(app: Context, r: Ring) {
    if (r.onScreen) return
    post(app, r)
    if (!NotificationManagerCompat.from(app).areNotificationsEnabled()) openRingScreen(app)
  }

  private fun canShowWhileBlocked(app: Context) =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU ||
      NotificationManagerCompat.from(app).areNotificationsEnabled()

  private fun makeSureVisible(app: Context, r: Ring, last: Boolean) {
    if (ring !== r || r.onScreen) return
    val shown =
      try {
        manager(app).activeNotifications.any { it.id == NOTIFICATION_ID }
      } catch (_: Exception) {
        true
      }
    if (shown) return
    post(app, r)
    if (last) openRingScreen(app)
  }

  /** Android may refuse this from the background; the sound and vibration go on either way. */
  private fun openRingScreen(app: Context) {
    try {
      app.startActivity(activityIntent(app, ACTION_OPEN))
    } catch (e: Exception) {
      Log.w(TAG, "could not open the ring screen", e)
    }
  }

  // ── Notification ─────────────────────────────────────────────────────────

  private fun post(app: Context, r: Ring) {
    try {
      createChannel(app)
      manager(app).notify(NOTIFICATION_ID, build(app, r))
    } catch (e: Exception) {
      Log.w(TAG, "could not show the call", e)
    }
  }

  private fun build(app: Context, r: Ring): Notification {
    val open = activity(app, ACTION_OPEN, 1)
    val answer = activity(app, ACTION_ANSWER, 2)
    val decline =
      PendingIntent.getBroadcast(
        app,
        3,
        Intent(app, HopeChatCallActionReceiver::class.java).setAction(ACTION_DECLINE),
        PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    val person = Person.Builder().setName(r.group ?: r.caller).setImportant(true)
    r.photo?.let { person.setIcon(IconCompat.createWithBitmap(it)) }
    val kind =
      app.getString(if (r.video) R.string.incoming_video_call else R.string.incoming_voice_call)
    val text =
      if (r.group != null) app.getString(R.string.incoming_group_call, r.caller) else kind
    return NotificationCompat.Builder(app, CHANNEL_ID)
      .setSmallIcon(R.drawable.ic_stat_notification)
      .setColor(ContextCompat.getColor(app, R.color.notification_accent))
      .setContentTitle(r.group ?: r.caller)
      .setContentText(text)
      .setStyle(
        NotificationCompat.CallStyle.forIncomingCall(person.build(), decline, answer)
          .setIsVideo(r.video))
      .setCategory(NotificationCompat.CATEGORY_CALL)
      .setPriority(NotificationCompat.PRIORITY_MAX)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setOngoing(true)
      .setAutoCancel(false)
      .setOnlyAlertOnce(true)
      // Also when the process is gone by then.
      .setTimeoutAfter(maxOf(1_000L, RING_MS - (System.currentTimeMillis() - r.startedAt)))
      .setContentIntent(open)
      .setFullScreenIntent(open, true)
      .build()
  }

  private fun createChannel(app: Context) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val nm = manager(app)
    OLD_CHANNEL_IDS.forEach { nm.deleteNotificationChannel(it) }
    val channel =
      NotificationChannel(
        CHANNEL_ID,
        app.getString(R.string.incoming_calls_channel),
        NotificationManager.IMPORTANCE_HIGH)
    // Sound and vibration loop in HopeChatRinger.
    channel.setSound(null, null)
    channel.enableVibration(false)
    channel.enableLights(true)
    channel.lockscreenVisibility = Notification.VISIBILITY_PUBLIC
    nm.createNotificationChannel(channel)
  }

  private fun activity(app: Context, action: String, code: Int): PendingIntent =
    PendingIntent.getActivity(
      app,
      code,
      activityIntent(app, action),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)

  private fun activityIntent(app: Context, action: String): Intent =
    Intent(app, MainActivity::class.java)
      .setAction(action)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)

  // ── Helpers ──────────────────────────────────────────────────────────────

  private fun loadPhoto(app: Context, r: Ring) {
    if (!r.photoUrl.startsWith("https://")) return
    Thread {
        val photo =
          try {
            val connection = URL(r.photoUrl).openConnection() as HttpURLConnection
            connection.connectTimeout = 4_000
            connection.readTimeout = 4_000
            try {
              connection.inputStream.use { BitmapFactory.decodeStream(it) }?.let { circle(it) }
            } finally {
              connection.disconnect()
            }
          } catch (_: Exception) {
            null
          }
        if (photo != null) {
          main.post {
            if (ring === r) {
              r.photo = photo
              if (!r.onScreen) post(app, r)
            }
          }
        }
      }
      .start()
  }

  private fun circle(source: Bitmap): Bitmap {
    val size = 192
    val side = minOf(source.width, source.height)
    val square =
      Bitmap.createBitmap(
        source, (source.width - side) / 2, (source.height - side) / 2, side, side)
    val scaled = Bitmap.createScaledBitmap(square, size, size, true)
    val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val paint = Paint(Paint.ANTI_ALIAS_FLAG)
    paint.shader = BitmapShader(scaled, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP)
    Canvas(out).drawCircle(size / 2f, size / 2f, size / 2f, paint)
    return out
  }

  private fun wakeScreen(app: Context) {
    try {
      val power = app.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
      if (power.isInteractive) return
      @Suppress("DEPRECATION")
      power
        .newWakeLock(
          PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP,
          "HopeChat:incomingCall")
        .acquire(10_000L)
    } catch (_: Exception) {
      /* the ring is still heard */
    }
  }

  /** Android can end the process while the notification stays: its buttons must still work. */
  private fun remember(app: Context, r: Ring) {
    prefs(app).edit().putString("json", r.json).putLong("at", r.startedAt).apply()
  }

  private fun recall(app: Context): String? {
    val at = prefs(app).getLong("at", 0L)
    if (System.currentTimeMillis() - at !in 0..(RING_MS + 5_000L)) return null
    return prefs(app).getString("json", null)
  }

  private fun prefs(app: Context) = app.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun manager(context: Context) =
    context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
}
