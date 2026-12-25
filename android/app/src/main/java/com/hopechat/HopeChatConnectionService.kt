package com.hopechat

import android.content.Context
import android.os.Build
import android.telecom.Connection
import android.telecom.ConnectionRequest
import android.telecom.ConnectionService
import android.telecom.DisconnectCause
import android.telecom.PhoneAccountHandle
import android.telecom.TelecomManager
import android.telecom.VideoProfile
import androidx.annotation.RequiresApi

/** Tells Android that HopeChat has a call ringing. See [HopeChatIncomingCall]. */
@RequiresApi(Build.VERSION_CODES.O)
class HopeChatConnectionService : ConnectionService() {
  override fun onCreateIncomingConnection(
    account: PhoneAccountHandle?,
    request: ConnectionRequest?,
  ): Connection =
    HopeChatIncomingCall.connect(this)
      ?: Connection.createFailedConnection(DisconnectCause(DisconnectCause.CANCELED))

  /** For example during an emergency call, or when another call may not be interrupted. */
  override fun onCreateIncomingConnectionFailed(
    account: PhoneAccountHandle?,
    request: ConnectionRequest?,
  ) {
    HopeChatIncomingCall.onTelecomFailed(this)
  }
}

@RequiresApi(Build.VERSION_CODES.O)
class HopeChatRingConnection(private val app: Context, name: String, video: Boolean) : Connection() {
  init {
    connectionProperties = PROPERTY_SELF_MANAGED
    audioModeIsVoip = true
    setCallerDisplayName(name, TelecomManager.PRESENTATION_ALLOWED)
    videoState = if (video) VideoProfile.STATE_BIDIRECTIONAL else VideoProfile.STATE_AUDIO_ONLY
    setRinging()
  }

  override fun onShowIncomingCallUi() = HopeChatIncomingCall.onTelecomReady(app, this)

  /** Volume or power key: quiet, but the call can still be answered. */
  override fun onSilence() = HopeChatRinger.stop(app)

  override fun onAnswer(videoState: Int) = HopeChatIncomingCall.answerFromTelecom(app)

  override fun onAnswer() = HopeChatIncomingCall.answerFromTelecom(app)

  override fun onReject() = HopeChatIncomingCall.decline(app)

  override fun onDisconnect() = HopeChatIncomingCall.decline(app)

  override fun onAbort() = HopeChatIncomingCall.decline(app)

  fun close(cause: Int) {
    setDisconnected(DisconnectCause(cause))
    destroy()
  }
}
