import Foundation
import UserNotifications

/// Locked or hidden chats get "HopeChat" / "New message" only. Otherwise replaces
/// the generic banner body with the decrypted message (HC1 DMs and HCG1 groups). HC2 (double ratchet) is never run here. On any failure the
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
    // Locked or hidden chat: no sender, no text, no actions. Done first, so the
    // copy delivered when time runs out is already clean.
    let secret = NotificationService.isPrivate(userInfo: info, keys: shared.privateKeys)
    if secret, let mutable = mutable { NotificationService.makePrivate(mutable, bn: shared.bn) }
    // "Show previews" is off by default: then the banner keeps the server's
    // generic text, as on Android.
    if let mutable = mutable, !secret, shared.previews,
      let text = NotificationService.decryptedBody(userInfo: info, localUserId: shared.userId)
    {
      mutable.body = text
    }
    // Reply / Mark as read (the app registers the category's actions).
    if let mutable = mutable, !secret, let category = NotificationService.replyCategory(userInfo: info) {
      mutable.categoryIdentifier = category
    }
    // HopeChat's own message sound (bundled in the app, not this extension).
    if let mutable = mutable, let sound = NotificationService.messageSound(userInfo: info) {
      mutable.sound = UNNotificationSound(named: UNNotificationSoundName(sound))
    }
    // Muted chat: a push CANNOT be dropped from this extension (that needs the
    // restricted com.apple.developer.usernotifications.filtering entitlement),
    // so a muted chat still appears in the list, but without sound and
    // without lighting the screen.
    if let mutable = mutable, NotificationService.isMuted(userInfo: info, muted: shared.muted) {
      mutable.sound = nil
      if #available(iOS 15.0, *) { mutable.interruptionLevel = .passive }
    }
    contentHandler(mutable ?? request.content)
  }

  /// Sound file for a message push; nil for other types (server's sound stays).
  /// The backend marks group messages with `is_group` / `group_name`.
  static func messageSound(userInfo: [AnyHashable: Any]) -> String? {
    guard str(userInfo, "type").uppercased() == "MESSAGE" else { return nil }
    let isGroup = str(userInfo, "is_group", "isGroup").lowercased() == "true"
      || !str(userInfo, "group_name", "groupName").isEmpty
    return isGroup ? "hc_group.caf" : "hc_message.caf"
  }

  /// Message pushes for a chat the user muted. Calls and other types still ring.
  static func isMuted(userInfo: [AnyHashable: Any], muted: [String]) -> Bool {
    guard str(userInfo, "type").uppercased() == "MESSAGE" else { return false }
    let chatId = str(userInfo, "chatId", "chat_id")
    return !chatId.isEmpty && muted.contains(chatId)
  }

  /// A message, mention or reminder push for a locked or hidden chat: listed by the app (`keys` are
  /// "v1:<id>" / "v2:<id>"), or already redacted by the server. A push that does
  /// not say which system it is from matches either.
  static func isPrivate(userInfo: [AnyHashable: Any], keys: [String]) -> Bool {
    guard ["MESSAGE", "MENTION", "MESSAGE_REMINDER"].contains(str(userInfo, "type").uppercased()) else { return false }
    if str(userInfo, "redacted").lowercased() == "true" { return true }
    let chatId = str(userInfo, "chatId", "chat_id", "conversationId")
    guard !chatId.isEmpty else { return false }
    let isGroup = str(userInfo, "is_group", "isGroup").lowercased() == "true"
      || !str(userInfo, "group_name", "groupName").isEmpty
    let scope = isGroup ? "v2" : str(userInfo, "chat_scope", "chatScope").lowercased()
    let scopes = scope == "v1" || scope == "v2" ? [scope] : ["v1", "v2"]
    return scopes.contains { keys.contains("\($0):\(chatId)") }
  }

  static func makePrivate(_ content: UNMutableNotificationContent, bn: Bool) {
    content.title = "HopeChat"
    content.subtitle = ""
    content.body = bn ? "নতুন মেসেজ" : "New message"
    content.categoryIdentifier = ""
    content.attachments = []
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
  /// `previews` key (treated as off, the app's default) and no `muted` key (none muted).
  static func sharedState() -> (userId: String, previews: Bool, muted: [String], privateKeys: [String], bn: Bool) {
    guard
      let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup),
      let data = try? Data(contentsOf: dir.appendingPathComponent(sharedFile)),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      (obj["v"] as? Int) == 1,
      let id = obj["userId"] as? String
    else { return ("", false, [], [], false) }
    let muted = (obj["muted"] as? [Any])?.compactMap { ($0 as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) }
      .filter { !$0.isEmpty } ?? []
    let privateKeys = (obj["private"] as? [Any])?.compactMap { $0 as? String } ?? []
    return (id.trimmingCharacters(in: .whitespacesAndNewlines), (obj["previews"] as? Bool) == true, muted,
            privateKeys, (obj["bn"] as? Bool) == true)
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
