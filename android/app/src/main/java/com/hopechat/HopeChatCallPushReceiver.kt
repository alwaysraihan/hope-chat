package com.hopechat

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import io.invertase.firebase.common.SharedUtils
import org.json.JSONObject

/**
 * Sees every push next to React Native Firebase's own receiver and handles only calls, so a closed
 * app rings at once instead of after JavaScript has loaded. JavaScript still gets the same push and
 * finds the call already ringing.
 */
class HopeChatCallPushReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val extras = intent.extras ?: return
    val type = extras.getString("type") ?: return
    val room = extras.getString("liveKitRoom") ?: extras.getString("room") ?: return
    when (type) {
      "incoming_call" -> {
        // Open app: the ring screen comes from the socket or the same push in JavaScript.
        if (SharedUtils.isAppInForeground(context)) return
        val data = JSONObject()
        for (key in extras.keySet()) {
          if (key == "from" || key == "collapse_key" || key.startsWith("google.")) continue
          extras.getString(key)?.let { data.put(key, it) }
        }
        HopeChatIncomingCall.ring(context, data.toString())
      }
      "call_cancelled" ->
        HopeChatIncomingCall.cancel(
          context,
          room,
          extras.getString("ts")?.toLongOrNull() ?: 0L,
          handledElsewhere = !extras.getString("handledElsewhere").isNullOrEmpty())
    }
  }
}

/** Decline on the call notification. */
class HopeChatCallActionReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    if (intent.action == HopeChatIncomingCall.ACTION_DECLINE) HopeChatIncomingCall.decline(context)
  }
}

/** Runs the `HopeChatCallDeclined` task in registerBackgroundHandlers.ts, which tells the caller. */
class HopeChatCallDeclineService : HeadlessJsTaskService() {
  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val json = intent?.getStringExtra("json") ?: return null
    val data = Arguments.createMap()
    data.putString("json", json)
    return HeadlessJsTaskConfig("HopeChatCallDeclined", data, 20_000L, true)
  }
}
