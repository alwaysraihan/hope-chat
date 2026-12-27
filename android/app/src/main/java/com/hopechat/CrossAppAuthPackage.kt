package com.hopechat

import com.facebook.react.ReactPackage
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.uimanager.ViewManager

class CrossAppAuthPackage : ReactPackage {
  override fun createNativeModules(reactContext: ReactApplicationContext): List<NativeModule> {
    return listOf(
      CrossAppAuthModule(reactContext),
      HopeChatCallRingtoneModule(reactContext),
      HopeChatOverlayPermissionModule(reactContext),
      HopeChatBiometricModule(reactContext),
      HopeChatTorchModule(reactContext),
      HopeChatGeocoderModule(reactContext),
      HopeChatVideoTrimSupportModule(reactContext),
      HopeChatSecureModule(reactContext),
      HopeChatConversationModule(reactContext),
    )
  }

  override fun createViewManagers(reactContext: ReactApplicationContext): List<ViewManager<*, *>> {
    return emptyList()
  }
}
