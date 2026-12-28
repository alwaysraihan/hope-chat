import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import livekit_react_native
import RNBootSplash
import CallKit
import PushKit
import StoreKit
// RNCallKeep / RNVoipPushNotification are exposed via hopeChat-Bridging-Header.h
// instead of `import` — see that file's header comment for why.

import FirebaseCore

@main
class AppDelegate: UIResponder, UIApplicationDelegate, PKPushRegistryDelegate {
  var voipRegistry: PKPushRegistry?
  private let callObserver = CXCallObserver()

  /**
   * CallKit is not allowed in China (MIIT; App Review guideline 5). Off when the
   * device region is mainland China or the App Store account is the China
   * storefront. Without CallKit there is no PushKit either: iOS requires every
   * VoIP push to be reported to CallKit, so calls arrive as normal pushes there.
   * The answer is saved to UserDefaults so the JS side (Settings.get) skips its
   * CallKit setup too.
   */
  static let callKitAllowedKey = "hc_callkit_allowed"
  static func computeCallKitAllowed() -> Bool {
    let region: String?
    if #available(iOS 16, *) {
      region = Locale.current.region?.identifier
    } else {
      region = Locale.current.regionCode
    }
    if region?.uppercased() == "CN" { return false }
    if SKPaymentQueue.default().storefront?.countryCode.uppercased() == "CHN" { return false }
    return true
  }

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    // React Native Firebase already configures the default app from
    // GoogleService-Info.plist; configuring twice raises an exception.
    if FirebaseApp.app() == nil {
      FirebaseApp.configure()
    }
    LivekitReactNative.setup()
    // Your camera stays on for the other person while the call is in the small window (where the iPhone allows it).
    // By name, because the WebRTC pod's header is not visible to Swift.
    let shared = NSSelectorFromString("sharedInstance")
    if let options = NSClassFromString("LKRNWebRTCModuleOptions") as? NSObject.Type, options.responds(to: shared),
       let instance = options.perform(shared)?.takeUnretainedValue() as? NSObject {
      instance.setValue(true, forKey: "enableMultitaskingCameraAccess")
    }
    // Reply / Mark as read on message notifications: must be the first
    // notification delegate, installed before this method returns
    // (see HopeChatReplyRelay.swift).
    HopeChatReplyRelay.install()
    // The window and React Native itself start in SceneDelegate (UIScene life
    // cycle, required for apps built with the iOS 27 SDK).

    // Register for VoIP push credentials as early as possible — a call can
    // arrive before the JS bridge is up, so this cannot wait for the RN side
    // to ask for it. `pushRegistry(_:didUpdatePushCredentials:for:)` below
    // fires once the token is ready and hands it to RNVoipPushNotification,
    // whose JS listener (see IncomingCallListener.tsx) forwards it to the
    // backend for storage alongside the regular FCM token.
    let callKitAllowed = AppDelegate.computeCallKitAllowed()
    UserDefaults.standard.set(callKitAllowed, forKey: AppDelegate.callKitAllowedKey)
    if callKitAllowed {
      // Before any push: without its settings CallKit shows nothing, and iOS ends an app that takes
      // a VoIP push without showing a call. Answers given before JS runs are kept for it.
      RNCallKeep.setup([
        "appName": "HopeChat",
        "supportsVideo": true,
        "includesCallsInRecents": true,
        // No ringtoneSound: CallKit then plays the person's own ringtone.
      ])
      let registry = PKPushRegistry(queue: DispatchQueue.main)
      registry.delegate = self
      registry.desiredPushTypes = [.voIP]
      voipRegistry = registry
    }

    return true
  }

  // MARK: - PKPushRegistryDelegate

  func pushRegistry(_ registry: PKPushRegistry, didUpdate credentials: PKPushCredentials, for type: PKPushType) {
    RNVoipPushNotificationManager.didUpdate(credentials, forType: type.rawValue)
  }

  func pushRegistry(_ registry: PKPushRegistry, didInvalidatePushTokenFor type: PKPushType) {
    // The system calls this when a previously issued token stops being valid.
    // No client action needed — the backend simply stops using it once a
    // fresh registration replaces it.
  }

  /**
   * Apple requires CallKit to be told about an incoming call SYNCHRONOUSLY,
   * before this method returns (or `completion()` is called) — skipping this,
   * or being late enough times, gets VoIP push delivery throttled or revoked
   * for the app. None of this needs notification permission.
   * `uuid`/`callerName`/`handle` are whatever the backend's call-invite payload put in the push (see the backend's direct-APNs VoIP
   * send path), not derived here.
   */
  func pushRegistry(
    _ registry: PKPushRegistry,
    didReceiveIncomingPushWith payload: PKPushPayload,
    for type: PKPushType,
    completion: @escaping () -> Void
  ) {
    // Never reached in China (no registry there), but keep CallKit out regardless.
    if !AppDelegate.computeCallKitAllowed() {
      completion()
      return
    }
    let dict = payload.dictionaryPayload
    // CallKit takes a real UUID only; anything else would mean no call shown.
    let uuid = (dict["uuid"] as? String).flatMap { UUID(uuidString: $0) } ?? UUID()
    let callerName = (dict["callerName"] as? String) ?? "Incoming call"
    let handle = (dict["handle"] as? String) ?? callerName
    let hasVideo = (dict["hasVideo"] as? Bool) ?? false

    RNVoipPushNotificationManager.didReceiveIncomingPush(with: payload, forType: type.rawValue)

    RNCallKeep.reportNewIncomingCall(
      uuid.uuidString,
      handle: handle,
      handleType: "generic",
      hasVideo: hasVideo,
      localizedCallerName: callerName,
      supportsHolding: false,
      supportsDTMF: false,
      supportsGrouping: false,
      supportsUngrouping: false,
      fromPushKit: true,
      payload: dict,
      withCompletionHandler: completion
    )

    // Rings on its own from here. React Native starts alongside, so that Answer has a call to join
    // and the caller hanging up is heard.
    let app = UIApplication.shared
    var task = UIBackgroundTaskIdentifier.invalid
    let endTask = {
      guard task != .invalid else { return }
      app.endBackgroundTask(task)
      task = .invalid
    }
    task = app.beginBackgroundTask(withName: "incoming-call", expirationHandler: endTask)
    ReactNativeHost.shared.startWithoutWindow()

    // The caller gives up after a minute; the ring must not outlive that when no signal gets here.
    DispatchQueue.main.asyncAfter(deadline: .now() + 60) { [weak self] in
      let stillRinging = self?.callObserver.calls.contains {
        $0.uuid == uuid && !$0.hasConnected && !$0.hasEnded
      } ?? false
      if stillRinging {
        RNCallKeep.endCall(withUUID: uuid.uuidString, reason: Int32(CXCallEndedReason.unanswered.rawValue))
      }
      endTask()
    }
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  @objc func customizeRootView(_ rootView: RCTRootView) {
    RNBootSplash.initWithStoryboard("BootSplash", rootView: rootView)
    // The app's own light or dark setting arrives while the splash is up: keep the look iOS launched with.
    if rootView.responds(to: NSSelectorFromString("loadingView")),
       let splash = rootView.value(forKey: "loadingView") as? UIView {
      splash.overrideUserInterfaceStyle = UIScreen.main.traitCollection.userInterfaceStyle
    }
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
