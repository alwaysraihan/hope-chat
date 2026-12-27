import Foundation
#if canImport(UIKit)
import UIKit
#endif
import UserNotifications

/// Locked or hidden chats get "HopeChat" / "New message" only. Otherwise replaces
/// the generic banner body with the decrypted message. HC2 and HCG2 are opened read-only from a copy of the
/// app's keys (HopeChatRatchet): nothing is saved, so the chat keeps its place. On any failure the
/// server's original content is delivered untouched. Never logs.
final class NotificationService: UNNotificationServiceExtension {
  private var contentHandler: ((UNNotificationContent) -> Void)?
  private var bestAttempt: UNMutableNotificationContent?
  private let once = NSLock()

  private static let appGroup = "group.com.hopenity.shared"
  private static let sharedFile = "hopechat-nse-v1.json"

  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler contentHandler: @escaping (UNNotificationContent) -> Void
  ) {
    self.contentHandler = contentHandler
    // Tell the sender it arrived while the banner is being prepared.
    let confirmed = DispatchGroup()
    NotificationService.confirmDelivered(userInfo: request.content.userInfo, group: confirmed)
    let mutable = request.content.mutableCopy() as? UNMutableNotificationContent
    bestAttempt = mutable
    let info = request.content.userInfo
    let shared = NotificationService.sharedState()
    // Locked or hidden chat: no sender, no text, no actions. Done first, so the
    // copy delivered when time runs out is already clean.
    let secret = NotificationService.isPrivate(userInfo: info, keys: shared.privateKeys)
    if secret, let mutable = mutable { NotificationService.makePrivate(mutable, bn: shared.bn) }
    if let mutable = mutable, !secret {
      NotificationService.applyPreview(mutable, userInfo: info, previews: shared.previews,
                                       localUserId: shared.userId, bn: shared.bn)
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
    // iOS may stop this extension once the banner is handed over, so the confirmation gets a moment first.
    bestAttempt = mutable ?? (request.content.mutableCopy() as? UNMutableNotificationContent)
    DispatchQueue.global(qos: .userInitiated).async {
      _ = confirmed.wait(timeout: .now() + 1)
      self.finish()
    }
  }

  /// Shows the banner, once.
  private func finish() {
    once.lock()
    let handler = contentHandler
    contentHandler = nil
    once.unlock()
    if let handler = handler, let content = bestAttempt { handler(content) }
  }

  /// "Delivered" for the sender, also with the app closed. The push carries a signed ticket, so no login is needed.
  /// Android does the same in src/services/deliveryAck.ts.
  static func confirmDelivered(userInfo: [AnyHashable: Any], group: DispatchGroup) {
    let ticket = str(userInfo, "delivery_ticket")
    guard !ticket.isEmpty, let url = URL(string: "https://api.hopenity.com/api/v2/chats/delivered"),
      let body = try? JSONSerialization.data(withJSONObject: ["ticket": ticket]) else { return }
    var request = URLRequest(url: url, timeoutInterval: 8)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.httpBody = body
    group.enter()
    URLSession.shared.dataTask(with: request) { _, _, _ in group.leave() }.resume()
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
    content.body = genericBody(bn: bn)
    content.categoryIdentifier = ""
    content.attachments = []
  }

  static func genericBody(bn: Bool) -> String { bn ? "নতুন মেসেজ" : "New message" }

  /// "Show previews" (on unless turned off) decides what a message banner says, as on
  /// Android. Off: generic text, also for chats that were never encrypted. On: the
  /// decrypted text; if it cannot be read the server's placeholder stays.
  static func applyPreview(_ content: UNMutableNotificationContent, userInfo info: [AnyHashable: Any],
                           previews: Bool, localUserId: String, bn: Bool) {
    guard str(info, "type").uppercased() == "MESSAGE" else { return }
    guard previews else {
      content.body = genericBody(bn: bn)
      return
    }
    if let wire = decryptedBody(userInfo: info, localUserId: localUserId) {
      let text = previewText(wire)
      if placeLabel(wire) != nil { attachPin(content) }
      let group = str(info, "is_group", "isGroup").lowercased() == "true"
        || !str(info, "group_name", "groupName").isEmpty
      let sender = str(info, "sender_name", "senderName")
      content.body = group && !sender.isEmpty ? "\(sender): \(text)" : text
    } else if str(info, "cipher").isEmpty {
      if placeLabel(content.body) != nil { attachPin(content) }
      content.body = previewText(content.body)
    }
  }

  /// "Location", "Live location" or "Location request"; nil for anything else. No emoji: the banner
  /// carries the app's own pin. Coordinates and the `#k=` live-position key are never shown.
  static func placeLabel(_ body: String) -> String? {
    let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
    if text.hasPrefix("📍 Location request: ") { return "Location request" }
    return ["Live location", "Location"].first { text.hasPrefix("📍 \($0): https://maps.apple.com/") }
  }

  /// HopeChat's pink map pin as the banner's small picture. A notification's text cannot hold an icon.
  static func attachPin(_ content: UNMutableNotificationContent) {
    #if canImport(UIKit)
    let size = CGSize(width: 180, height: 180)
    let format = UIGraphicsImageRendererFormat()
    format.scale = 1
    let png = UIGraphicsImageRenderer(size: size, format: format).pngData { _ in
      UIColor(red: 1, green: 0.306, blue: 0.549, alpha: 1).setFill()
      UIRectFill(CGRect(origin: .zero, size: size))
      let pin = UIBezierPath()
      pin.move(to: CGPoint(x: 90, y: 148))
      pin.addCurve(to: CGPoint(x: 48, y: 76), controlPoint1: CGPoint(x: 72, y: 126), controlPoint2: CGPoint(x: 48, y: 102))
      pin.addArc(withCenter: CGPoint(x: 90, y: 76), radius: 42, startAngle: .pi, endAngle: 0, clockwise: true)
      pin.addCurve(to: CGPoint(x: 90, y: 148), controlPoint1: CGPoint(x: 132, y: 102), controlPoint2: CGPoint(x: 108, y: 126))
      pin.close()
      pin.append(UIBezierPath(ovalIn: CGRect(x: 74, y: 60, width: 32, height: 32)))
      pin.usesEvenOddFillRule = true
      UIColor.white.setFill()
      pin.fill()
    }
    let file = FileManager.default.temporaryDirectory.appendingPathComponent("\(UUID().uuidString).png")
    guard (try? png.write(to: file)) != nil,
      let picture = try? UNNotificationAttachment(identifier: "pin", url: file) else { return }
    content.attachments = [picture]
    #endif
  }

  /// Swift port of src/services/notifications/notificationPreviewText.ts.
  static func previewText(_ body: String) -> String {
    let text = body.trimmingCharacters(in: .whitespacesAndNewlines)
    if text.isEmpty { return body }
    func matches(_ pattern: String) -> Bool {
      text.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
    }

    if let place = placeLabel(text) { return place }
    if matches("^https?://[^\\s#]+#hcfile=1&n=[^\\s&]+(&s=[0-9]{1,12})?(&k=[A-Za-z0-9_-]{43})?$") {
      return "📎 \(documentName(text))"
    }
    if text.hasPrefix("{"),
      let obj = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
      (obj["hcPoll"] as? Int) == 1, let question = obj["q"] as? String, obj["o"] is [Any]
    { return "📊 \(question)" }
    if text.hasPrefix("__hopechat_post__:") { return "📝 Shared a post" }
    if text.hasPrefix("__hopechat_media__:") {
      if matches("\"kind\"\\s*:\\s*\"image\"") { return "📷 Photo" }
      return matches("\"kind\"\\s*:\\s*\"voice\"") ? "🎤 Voice message" : "📎 Attachment"
    }
    if text.hasPrefix("JSON:") {
      return matches("\"type\"\\s*:\\s*\"donation_request\"") ? "💝 Donation request" : "New message"
    }
    return mediaLabel(text) ?? body
  }

  private static let documentHosts = ["cdn.hopenity.com", "hopenity.nikolacdn.com", "hopenitymedia.b-cdn.net", "api.nikolacdn.com"]

  private static let mediaByExtension: [(extensions: [String], label: String)] = [
    (["jpg", "jpeg", "png", "webp", "heic"], "📷 Photo"),
    (["gif"], "GIF"),
    (["mp4", "mov", "m3u8", "webm", "mkv", "avi", "3gp", "m4v"], "🎬 Video"),
    (["m4a"], "🎤 Voice message"),
    (["mp3", "aac", "ogg", "oga", "opus", "wav", "amr", "3ga", "caf", "weba", "flac"], "🎧 Audio"),
  ]

  /// A message that is nothing but a media or CDN link. Other links stay as typed.
  private static func mediaLabel(_ text: String) -> String? {
    guard text.rangeOfCharacter(from: .whitespacesAndNewlines) == nil,
      let scheme = text.range(of: "^https?://", options: [.regularExpression, .caseInsensitive])
    else { return nil }
    let address = text[scheme.upperBound...].prefix { $0 != "?" && $0 != "#" }
    let host = String(address.prefix { $0 != "/" })
    var path = String(address.dropFirst(host.count)).lowercased()
    // An encrypted file names its type after the `#` instead (src/services/e2ee/mediaLink.ts).
    if text.range(of: "#hce=[A-Za-z0-9_-]{43}\\.[0-9]{1,12}\\.[a-z0-9]{1,5}$", options: .regularExpression) != nil { path = text }
    if host.isEmpty { return nil }
    // Our own stickers (src/services/v2/stickerWire.ts).
    if text.range(of: "^https://cdn\\.hopenity\\.com/stickers/[^\\s?#]+\\?sticker=[a-z]+$", options: .regularExpression) != nil { return "Sticker" }
    for kind in mediaByExtension where kind.extensions.contains(where: { path.hasSuffix(".\($0)") }) {
      return kind.label
    }
    return documentHosts.contains(host.lowercased()) ? "📎 Attachment" : nil
  }

  /// The file name from a document wire. It comes from another person: no paths,
  /// control or direction-override characters, bounded length.
  private static func documentName(_ wire: String) -> String {
    guard let start = wire.range(of: "&n=") else { return "File" }
    let encoded = String(wire[start.upperBound...].prefix { $0 != "&" })
    let base = (encoded.removingPercentEncoding ?? "").components(separatedBy: CharacterSet(charactersIn: "/\\")).last ?? ""
    let clean = base.replacingOccurrences(
      of: "[\\u0000-\\u001f\\u200e\\u200f\\u202a-\\u202e\\u2066-\\u2069]", with: "_", options: .regularExpression)
    return clean.isEmpty ? "File" : String(clean.prefix(80))
  }

  override func serviceExtensionTimeWillExpire() {
    finish()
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
  /// `previews` key (treated as off until the app writes it again at its next start) and no `muted` key (none muted).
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

  /// The message as it was sent (`previewText` makes it fit to show). No side effects; nil = keep server text.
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
    } else if HopeChatRatchet.handles(cipher), let keys = HopeChatKeyVault.load() {
      out = HopeChatRatchet.peek(wire: cipher, chatId: chatId,
                                 senderUserId: str(userInfo, "sender_user_id", "senderUserId"), keys: keys)
    }
    guard let text = out, !text.isEmpty, text != cipher else { return nil }
    return readableTimerText(text)
  }
}
