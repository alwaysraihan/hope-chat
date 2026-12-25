import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import UIKit

/// React Native, once per process, with or without a window.
///
/// A call push starts a closed app in the background, and there iOS creates no scene. When React
/// Native started only with the scene, answering on the lock screen connected to nothing: the call
/// screen that joins the call never ran. So a push starts it without a window, and the window takes
/// the same view over when the person opens the app.
final class ReactNativeHost {
  static let shared = ReactNativeHost()

  private let delegate = ReactNativeDelegate()
  private var factory: RCTReactNativeFactory?
  private var controller: UIViewController?

  func startWithoutWindow() {
    if controller == nil { controller = makeController(launchOptions: nil) }
  }

  func attach(to window: UIWindow, connectionOptions: UIScene.ConnectionOptions) {
    let alreadyRunning = controller != nil
    if controller == nil {
      var options: [AnyHashable: Any] = [:]
      if let url = connectionOptions.urlContexts.first?.url {
        options[UIApplication.LaunchOptionsKey.url] = url
      }
      if let activity = connectionOptions.userActivities.first {
        options[UIApplication.LaunchOptionsKey.userActivityDictionary] = [
          UIApplication.LaunchOptionsKey.userActivityType: activity.activityType,
          "UIApplicationLaunchOptionsUserActivityKey": activity,
        ] as [AnyHashable: Any]
      }
      controller = makeController(launchOptions: options)
    }
    window.rootViewController = controller
    window.makeKeyAndVisible()
    // The link that opened the window: a running app gets it as an event, not as its first link.
    if alreadyRunning, let scene = window.windowScene {
      if !connectionOptions.urlContexts.isEmpty {
        RCTLinkingManager.scene(scene, openURLContexts: connectionOptions.urlContexts)
      }
      if let activity = connectionOptions.userActivities.first {
        RCTLinkingManager.scene(scene, continue: activity)
      }
    }
  }

  private func makeController(launchOptions: [AnyHashable: Any]?) -> UIViewController {
    delegate.dependencyProvider = RCTAppDependencyProvider()
    let factory = RCTReactNativeFactory(delegate: delegate)
    self.factory = factory
    let view = factory.rootViewFactory.view(
      withModuleName: "hopeChat",
      initialProperties: nil,
      launchOptions: launchOptions
    )
    let controller = delegate.createRootViewController()
    delegate.setRootView(view, toRootViewController: controller)
    return controller
  }
}

/// Owns the window (RN 0.89 template, UIScene life cycle).
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene else {
      return
    }

    let window = UIWindow(windowScene: windowScene)
    self.window = window
    ReactNativeHost.shared.attach(to: window, connectionOptions: connectionOptions)
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    RCTLinkingManager.scene(scene, openURLContexts: URLContexts)
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    RCTLinkingManager.scene(scene, continue: userActivity)
  }
}
