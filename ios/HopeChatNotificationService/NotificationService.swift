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
    if let mutable = mutable,
      let text = NotificationService.decryptedBody(userInfo: request.content.userInfo)
    {
      mutable.body = text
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

  static func localUserId() -> String {
    guard
      let dir = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup),
      let data = try? Data(contentsOf: dir.appendingPathComponent(sharedFile)),
      let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
      (obj["v"] as? Int) == 1,
      let id = obj["userId"] as? String
    else { return "" }
    return id.trimmingCharacters(in: .whitespacesAndNewlines)
  }

  /// Pure of side effects apart from reading the shared file; nil = keep server text.
  static func decryptedBody(userInfo: [AnyHashable: Any]) -> String? {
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
      let me = localUserId()
      guard !peer.isEmpty, !me.isEmpty else { return nil }
      out = HopeChatCrypto.decryptDM(wire: cipher, localUserId: me, peerUserId: peer, chatId: chatId)
    }
    guard let text = out, !text.isEmpty, text != cipher else { return nil }
    return text
  }
}
