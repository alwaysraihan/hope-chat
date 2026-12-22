import Foundation
import UIKit
import UserNotifications

/// Catches Reply / Mark as read / Mute on message notifications, and nothing else.
///
/// Why this exists: React Native Firebase and notifee both install themselves
/// as the notification-center delegate and chain to whichever was there
/// before. For a REMOTE push, neither passes a text-input response to JS in
/// every install order, so a typed reply could be lost. And when the app was
/// killed, iOS launches it in the background with no scene, so React Native
/// (started by SceneDelegate) does not run at all.
///
/// So this relay is installed FIRST, in `didFinishLaunching`; both libraries
/// then wrap it and forward to it. It only acts on "hc_reply" / "hc_read" / "hc_mute":
/// it writes the action to a queue file in the App Group and pokes
/// NSUserDefaults, which JS watches (`Settings.watchKeys`). JS seals and sends
/// the reply through the same code as an in-app send, then deletes the file.
/// If JS is not running (app was killed), the reply waits for the next open,
/// and a local notification says so — a queued reply is never shown as sent.
///
/// Every other response is completed untouched (the libraries above already
/// handled it before forwarding here). `willPresent` is deliberately not
/// implemented: RN Firebase defers to the inner delegate when it is, which
/// would change how foreground pushes are shown.
@objc final class HopeChatReplyRelay: NSObject, UNUserNotificationCenterDelegate {
  static let shared = HopeChatReplyRelay()

  static let appGroup = "group.com.hopenity.shared"
  static let queueFolder = "hopechat-reply-queue"
  static let replyAction = "hc_reply"
  static let readAction = "hc_read"
  static let muteAction = "hc_mute"
  /// The notification extension's shared file (see notificationShared.ts).
  static let sharedFile = "hopechat-nse-v1.json"
  /// NSUserDefaults key JS watches; its value only changes, it carries no data.
  static let tickKey = "hc_reply_queue_tick"

  /// Call in `application(_:didFinishLaunchingWithOptions:)`, before returning.
  @objc static func install() {
    let center = UNUserNotificationCenter.current()
    if center.delegate == nil { center.delegate = shared }
  }

  func userNotificationCenter(
    _ center: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler completionHandler: @escaping () -> Void
  ) {
    let action = response.actionIdentifier
    guard action == Self.replyAction || action == Self.readAction || action == Self.muteAction else {
      completionHandler()
      return
    }

    var text = ""
    if let input = response as? UNTextInputNotificationResponse { text = input.userText }
    let trimmed = text.trimmingCharacters(in: .whitespacesAndNewlines)
    if action == Self.replyAction && trimmed.isEmpty {
      completionHandler()
      return
    }

    var data: [String: String] = [:]
    for (key, value) in response.notification.request.content.userInfo {
      guard let k = key as? String else { continue }
      if let s = value as? String {
        data[k] = s
      } else if let n = value as? NSNumber {
        data[k] = n.stringValue
      }
    }
    let chatId = data["chatId"] ?? data["chat_id"] ?? ""
    // Silence the next pushes now: JS may not run until the app is opened.
    if action == Self.muteAction { Self.silence(chatId: chatId) }
    let item: [String: Any] = [
      "v": 1,
      "id": UUID().uuidString.lowercased(),
      "action": action,
      "text": action == Self.replyAction ? text : "",
      "data": data,
      "at": Int(Date().timeIntervalSince1970 * 1000),
    ]

    guard Self.enqueue(item) else {
      if action == Self.replyAction {
        Self.notify(chatId: chatId, body: "Your reply was not sent. Open HopeChat to reply.", after: 1)
      }
      completionHandler()
      return
    }
    if action == Self.replyAction {
      // Withdrawn by JS (same identifier) once the reply has really gone.
      Self.notify(chatId: chatId, body: "Your reply will send when you open HopeChat.", after: 6)
    }

    // Wake JS if it is running (foreground, or alive in the background).
    UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: Self.tickKey)

    // Keep the app awake briefly so a running JS can send before suspension.
    let app = UIApplication.shared
    var task: UIBackgroundTaskIdentifier = .invalid
    task = app.beginBackgroundTask(withName: "hc_reply") {
      if task != .invalid { app.endBackgroundTask(task) }
      task = .invalid
    }
    DispatchQueue.main.asyncAfter(deadline: .now() + 8) {
      completionHandler()
      if task != .invalid { app.endBackgroundTask(task) }
      task = .invalid
    }
  }

  /// One file per action, written atomically, so JS can claim each exactly once.
  static func enqueue(_ item: [String: Any]) -> Bool {
    guard
      let id = item["id"] as? String,
      let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup),
      let json = try? JSONSerialization.data(withJSONObject: item)
    else { return false }
    let dir = root.appendingPathComponent(queueFolder, isDirectory: true)
    do {
      try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
      try json.write(to: dir.appendingPathComponent("\(id).json"), options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      return true
    } catch {
      return false
    }
  }

  /// Add the chat to the extension's `muted` list. JS rewrites the file from
  /// its own list once it has processed the queued action.
  static func silence(chatId: String) {
    guard
      !chatId.isEmpty,
      let root = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
    else { return }
    let url = root.appendingPathComponent(sharedFile)
    guard
      let data = try? Data(contentsOf: url),
      var obj = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    else { return }
    var muted = obj["muted"] as? [String] ?? []
    if muted.contains(chatId) { return }
    muted.append(chatId)
    obj["muted"] = muted
    if let out = try? JSONSerialization.data(withJSONObject: obj) {
      try? out.write(to: url, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
    }
  }

  static func notify(chatId: String, body: String, after seconds: TimeInterval) {
    guard !chatId.isEmpty else { return }
    let content = UNMutableNotificationContent()
    content.title = "HopeChat"
    content.body = body
    content.threadIdentifier = "chat_\(chatId)"
    let trigger = UNTimeIntervalNotificationTrigger(timeInterval: max(1, seconds), repeats: false)
    let request = UNNotificationRequest(
      identifier: "hc_reply_pending_\(chatId)", content: content, trigger: trigger)
    UNUserNotificationCenter.current().add(request)
  }
}
