import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import livekit_react_native
import RNBootSplash
import PushKit
import StoreKit
// RNCallKeep / RNVoipPushNotification are exposed via hopeChat-Bridging-Header.h
// instead of `import` — see that file's header comment for why.

import FirebaseCore

@main
class AppDelegate: UIResponder, UIApplicationDelegate, PKPushRegistryDelegate {
  var voipRegistry: PKPushRegistry?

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
      // CallKit reads the settings JS saved last time; a VoIP push can arrive
      // before JS runs after an update, so add the ringtone here too.
      let key = "RNCallKeepSettings"
      if var settings = UserDefaults.standard.dictionary(forKey: key) {
        settings["ringtoneSound"] = "hc_ringtone.caf"
        UserDefaults.standard.set(settings, forKey: key)
      }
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
   * for the app. `uuid`/`callerName`/`handle` are whatever the backend's
   * call-invite payload put in the push (see the backend's direct-APNs VoIP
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
    let uuid = (dict["uuid"] as? String) ?? UUID().uuidString
    let callerName = (dict["callerName"] as? String) ?? "Incoming call"
    let handle = (dict["handle"] as? String) ?? callerName
    let hasVideo = (dict["hasVideo"] as? Bool) ?? false

    RNVoipPushNotificationManager.addCompletionHandler(uuid, completionHandler: completion)
    RNVoipPushNotificationManager.didReceiveIncomingPush(with: payload, forType: type.rawValue)

    RNCallKeep.reportNewIncomingCall(
      uuid,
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
      withCompletionHandler: nil
    )
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  var window: UIWindow?
  var reactNativeFactory: RCTReactNativeFactory?

  @objc func customizeRootView(_ rootView: RCTRootView) {
    RNBootSplash.initWithStoryboard("BootSplash", rootView: rootView)
    SplashCircle.attach(to: rootView)
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}

/// A circle that closes round the logo on the splash screen: two arcs start either side of it and meet, then the
/// circle sends out a soft ring now and then. Core Animation draws it outside the app's process, so it stays smooth
/// while the app loads. It sits in the splash view, so it fades out and goes away with it.
/// Android: res/drawable/splash_circle.xml, same sizes and timing.
enum SplashCircle {
  static func attach(to rootView: UIView?) {
    guard let rootView, rootView.responds(to: NSSelectorFromString("loadingView")),
          let splash = rootView.value(forKey: "loadingView") as? UIView,
          let logo = splash.subviews.first(where: { $0 is UIImageView })
    else { return }

    // The app's own light or dark setting arrives while the splash is up: keep the look iOS launched with.
    splash.overrideUserInterfaceStyle = UIScreen.main.traitCollection.userInterfaceStyle

    // HopeChat's mark is a 96pt rounded square, so the circle is a little wider than Hopenity's to clear its corners.
    let size: CGFloat = 220
    let circle = UIView()
    circle.isUserInteractionEnabled = false
    circle.translatesAutoresizingMaskIntoConstraints = false
    splash.addSubview(circle)
    NSLayoutConstraint.activate([
      circle.widthAnchor.constraint(equalToConstant: size),
      circle.heightAnchor.constraint(equalToConstant: size),
      circle.centerXAnchor.constraint(equalTo: logo.centerXAnchor),
      circle.centerYAnchor.constraint(equalTo: logo.centerYAnchor),
    ])

    let center = CGPoint(x: size / 2, y: size / 2)
    func ring(from start: CGFloat, to end: CGFloat, width: CGFloat) -> CAShapeLayer {
      let layer = CAShapeLayer()
      layer.frame = CGRect(x: 0, y: 0, width: size, height: size)
      layer.path = UIBezierPath(
        arcCenter: center, radius: 68, startAngle: start, endAngle: end, clockwise: true
      ).cgPath
      layer.fillColor = nil
      layer.strokeColor = UIColor(red: 1, green: 78 / 255, blue: 140 / 255, alpha: 1).cgColor
      layer.lineWidth = width
      layer.lineCap = .round
      circle.layer.addSublayer(layer)
      return layer
    }

    let arcs = [
      ring(from: .pi / 2, to: .pi * 1.5, width: 2),
      ring(from: -.pi / 2, to: .pi / 2, width: 2),
    ]
    // Reduce Motion: the closed circle, still.
    if UIAccessibility.isReduceMotionEnabled { return }

    let now = CACurrentMediaTime()
    func animate(
      _ layer: CALayer, _ key: String, _ from: CGFloat, _ to: CGFloat,
      delay: Double, duration: Double, timing: CAMediaTimingFunction, repeats: Float = 1
    ) {
      let animation = CABasicAnimation(keyPath: key)
      animation.fromValue = from
      animation.toValue = to
      animation.beginTime = now + delay
      animation.duration = duration
      animation.timingFunction = timing
      animation.repeatCount = repeats
      animation.fillMode = .backwards
      layer.add(animation, forKey: key)
    }

    // iOS cross-fades from its own launch picture first, so this starts a moment later than on Android.
    let standard = CAMediaTimingFunction(controlPoints: 0.4, 0, 0.2, 1)
    for arc in arcs {
      animate(arc, "strokeStart", 0.5, 0, delay: 0.2, duration: 0.6, timing: standard)
      animate(arc, "strokeEnd", 0.5, 1, delay: 0.2, duration: 0.6, timing: standard)
    }
    let ripple = ring(from: -.pi / 2, to: .pi * 1.5, width: 1.5)
    ripple.opacity = 0
    let out = CAMediaTimingFunction(name: .easeOut)
    animate(ripple, "transform.scale", 1, 1.45, delay: 0.8, duration: 1.7, timing: out, repeats: 6)
    let fade = CAKeyframeAnimation(keyPath: "opacity")
    fade.values = [0, 0.45, 0]
    fade.keyTimes = [0, 0.15, 1]
    fade.beginTime = now + 0.8
    fade.duration = 1.7
    fade.timingFunction = out
    fade.repeatCount = 6
    ripple.add(fade, forKey: "opacity")
  }
}
