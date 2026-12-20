import Foundation
import UserNotifications

/// Replaces the generic banner body with the decrypted message (HC1 DMs and
/// HCG1 groups). HC2 (double ratchet) is never run here. On any failure the
/// server's original content is delivered untouched. Never logs.
final class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttempt: UNMutableNotificationContent?

  private static let appGroup = "group.com.hopenity.shared"
  private static let sharedFile = "hopechat-nse-v1.json"

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    let mutable = request.content.mutableCopy() as? UNMutableNotificationContent
    bestAttempt = mutable
    let info = request.content.userInfo
    let shared = NotificationService.sharedState()
    // "Show previews" is off by default: then the banner keeps the server's
    // generic text, as on Android.
    if let mutable = mutable, shared.previews,
      let text = NotificationService.decryptedBody(userInfo: info, localUserId: shared.userId)
    {
      mutable.body = text
    }
    // Reply / Mark as read (the app registers the category's actions).
    if let mutable = mutable, let category = NotificationService.replyCategory(userInfo: info) {
      mutable.categoryIdentifier = category
    }
    contentHandler(mutable ?? request.content)
  }

  override func serviceExtensionTimeWillExpire() {
    if let handler = contentHandler, let content = bestAttempt { handler(content) }
  }

  private static func str(_ info: [AnyHashable: Any], _ keys: String...) -> String {
    for k in keys {
      if let v = info[k] {
        let s = String(describing: v).trimmingCharacters(in: .whitespacesAndNewlines)
        if !s.isEmpty { return s }
      }
    }
    return ""
  }

  /// What the app shares with us. A file from an older app build has no
  /// `previews` key: treat it as off, the app's default.
  static func sharedState() -> (userId: String, previews: Bool) {
    guard
      let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup),
      let data = try? Data(contentsOf: dir.appendingPathComponent(sharedFile)),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      (obj["v"] as? Int) == 1,
      let id = obj["userId"] as? String
    else { return ("", false) }
    return (id.trimmingCharacters(in: .whitespacesAndNewlines), (obj["previews"] as? Bool) == true)
  }

  /// A disappearing-timer message ("\u{2063}⏱ Disappearing messages: 24 hours [86400]")
  /// without its invisible marker and machine-readable seconds.
  static func readableTimerText(_ text: String) -> String {
    let marker = "\u{2063}⏱ Disappearing messages: "
    guard text.hasPrefix(marker) else { return text }
    var rest = String(text.dropFirst(marker.count))
    if let r = rest.range(of: #" \[\d{1,9}\]\s*$"#, options: .regularExpression) { rest.removeSubrange(r) }
    return "⏱ Disappearing messages: " + rest
  }

  static let replyCategoryId = "hc_message"

  /// Message pushes that may offer Reply: not redacted (locked or hidden chat),
  /// not the official account, and naming a chat.
  static func replyCategory(userInfo: [AnyHashable: Any]) -> String? {
    guard str(userInfo, "type").uppercased() == "MESSAGE" else { return nil }
    if str(userInfo, "redacted").lowercased() == "true" { return nil }
    let chatId = str(userInfo, "chatId", "chat_id")
    guard !chatId.isEmpty, chatId != "hopechat-official" else { return nil }
    return replyCategoryId
  }

  /// No side effects; nil = keep server text.
  static func decryptedBody(userInfo: [AnyHashable: Any], localUserId me: String) -> String? {
    guard str(userInfo, "type").uppercased() == "MESSAGE" else { return nil }
    if str(userInfo, "redacted").lowercased() == "true" { return nil }
    let cipher = str(userInfo, "cipher")
    let chatId = str(userInfo, "chatId", "chat_id")
    guard !cipher.isEmpty, !chatId.isEmpty else { return nil }

    var out: String?
    if cipher.hasPrefix(HopeChatCrypto.groupPrefix) {
      out = HopeChatCrypto.decryptGroup(wire: cipher, groupId: chatId)
    } else if cipher.hasPrefix(HopeChatCrypto.dmPrefix) {
      let peer = str(userInfo, "sender_user_id", "senderUserId")
      guard !peer.isEmpty, !me.isEmpty else { return nil }
      out = HopeChatCrypto.decryptDM(wire: cipher, localUserId: me, peerUserId: peer, chatId: chatId)
    }
    guard let text = out, !text.isEmpty, text != cipher else { return nil }
    return readableTimerText(text)
  }
}
