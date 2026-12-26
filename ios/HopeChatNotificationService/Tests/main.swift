// Run: ios/HopeChatNotificationService/Tests/run.sh
// Vectors were produced by the JS implementation (conversationCrypto.ts /
// groupConversationCrypto.ts logic): see key hex + wire strings below.
import Foundation
import CryptoKit
import UserNotifications

let msg = "Hello সালাম 👋 test"
let dmWire = "HC1:NY2leuc2z4mB8uiPVzRKTjT5WsIPmju49ss/USeR5qGiu3itaMK5CND/C+MsjmNH9TMp5Ul7wsxOtnMEiZs3Ccwz5BYavyo="
let grWire = "HCG1:CZ2FhX9n9va8t76AOF82w0bW3F0gMY60ZvTnTkDRXM0EeDCnl5jPHmHIxhaS0VlCIl+mL8Pg1i9+FPuHTv6vrzueyjH8Dw0="
let dmKeyHex = "b4968549d3b50a395aa7fa5ec97d67c7dd84243eec78c4243d0fe1e80b5a6cf2"
let grKeyHex = "68cbcaf5651a345dba06d90ac2381d34a99e7f60092673b15196f3453da481db"

var failed = 0
func check(_ name: String, _ ok: Bool) { print(ok ? "PASS" : "FAIL", name); if !ok { failed += 1 } }
func hex(_ k: SymmetricKey) -> String { k.withUnsafeBytes { $0.map { String(format: "%02x", $0) }.joined() } }

check("DM key matches JS (ids normalized + sorted)",
      hex(HopeChatCrypto.dmKey(localUserId: "user-200", peerUserId: " user-100", conversationId: "chat-abc")) == dmKeyHex)
check("DM key is symmetric",
      hex(HopeChatCrypto.dmKey(localUserId: "user-100", peerUserId: "user-200", conversationId: "chat-abc")) == dmKeyHex)
check("group stable key matches JS", hex(HopeChatCrypto.stableGroupKey(groupId: "grp-xyz")) == grKeyHex)
check("HC1 decrypts JS ciphertext",
      HopeChatCrypto.decryptDM(wire: dmWire, localUserId: "user-200", peerUserId: "user-100", chatId: "chat-abc") == msg)
check("HCG1 decrypts JS ciphertext", HopeChatCrypto.decryptGroup(wire: grWire, groupId: "grp-xyz") == msg)
check("wrong chat id fails closed",
      HopeChatCrypto.decryptDM(wire: dmWire, localUserId: "user-200", peerUserId: "user-100", chatId: "other") == nil)
check("wrong group fails closed", HopeChatCrypto.decryptGroup(wire: grWire, groupId: "grp-other") == nil)
check("HC2 / junk fails closed",
      HopeChatCrypto.decryptDM(wire: "HC2:abcd", localUserId: "a", peerUserId: "b", chatId: "c") == nil
      && HopeChatCrypto.decryptGroup(wire: "HCG1:@@@", groupId: "g") == nil
      && HopeChatCrypto.decryptGroup(wire: "HCG1:AAAA", groupId: "g") == nil)
// NotificationService helpers
let grpInfo: [AnyHashable: Any] = ["type": "MESSAGE", "chatId": "grp-xyz", "cipher": grWire]
check("reply category on a message push", NotificationService.replyCategory(userInfo: grpInfo) == "hc_message")
check("no reply on a redacted push",
      NotificationService.replyCategory(userInfo: ["type": "MESSAGE", "chatId": "5", "redacted": "true"]) == nil)
check("no reply on the official account",
      NotificationService.replyCategory(userInfo: ["type": "MESSAGE", "chatId": "hopechat-official"]) == nil)
check("no reply on other types", NotificationService.replyCategory(userInfo: ["type": "CALL", "chatId": "5"]) == nil)
check("group body decrypts", NotificationService.decryptedBody(userInfo: grpInfo, localUserId: "") == msg)
check("DM body needs our id",
      NotificationService.decryptedBody(
        userInfo: ["type": "MESSAGE", "chatId": "chat-1", "cipher": dmWire, "sender_user_id": "user-100"],
        localUserId: "") == nil)
check("timer message reads cleanly",
      NotificationService.readableTimerText("\u{2063}⏱ Disappearing messages: 24 hours [86400]") == "⏱ Disappearing messages: 24 hours")
check("ordinary text untouched", NotificationService.readableTimerText("hi [5]") == "hi [5]")
check("muted chat id is muted",
      NotificationService.isMuted(userInfo: ["type": "MESSAGE", "chat_id": "c1"], muted: ["c0", "c1"]))
check("other chat is not muted",
      !NotificationService.isMuted(userInfo: ["type": "MESSAGE", "chatId": "c2"], muted: ["c1"]))
check("calls ring even in a muted chat",
      !NotificationService.isMuted(userInfo: ["type": "CALL", "chatId": "c1"], muted: ["c1"]))
check("no chat id is never muted",
      !NotificationService.isMuted(userInfo: ["type": "MESSAGE"], muted: ["c1"]))
let locked = ["v1:5", "v2:9"]
func msg5(_ extra: [String: String]) -> [AnyHashable: Any] {
  var info: [String: String] = ["type": "MESSAGE", "chatId": "5"]
  info.merge(extra) { _, b in b }
  return info
}
check("locked v1 chat is private", NotificationService.isPrivate(userInfo: msg5(["chat_scope": "v1"]), keys: locked))
check("same id in the other system is not",
      !NotificationService.isPrivate(userInfo: msg5(["chat_scope": "v2"]), keys: locked))
check("unknown system matches either", NotificationService.isPrivate(userInfo: msg5([:]), keys: locked))
check("a group is v2", !NotificationService.isPrivate(userInfo: msg5(["is_group": "true"]), keys: locked))
check("redacted by the server is private",
      NotificationService.isPrivate(userInfo: msg5(["redacted": "true"]), keys: []))
check("calls are never rewritten",
      !NotificationService.isPrivate(userInfo: ["type": "CALL", "chatId": "5"], keys: locked))
let secret = UNMutableNotificationContent()
secret.title = "Asha"
secret.body = "see you"
secret.categoryIdentifier = "hc_message"
NotificationService.makePrivate(secret, bn: false)
check("private content is generic",
      secret.title == "HopeChat" && secret.body == "New message" && secret.categoryIdentifier.isEmpty)
NotificationService.makePrivate(secret, bn: true)
check("private content in Bangla", secret.body == "নতুন মেসেজ")
// Previews: wire formats become labels, and the setting decides what shows.
for (wire, label) in [
  ("📍 Live location: https://maps.apple.com/?ll=23.78000,90.41000\n#k=abcDEF", "Live location"),
  ("📍 Location request: please share your location", "Location request"),
  ("📍 Location: https://maps.apple.com/?ll=23.78000,90.41000", "Location"),
  ("https://cdn.hopenity.com/x/upload-1.jpg?v=2", "📷 Photo"),
  ("https://cdn.hopenity.com/stickers/3/a.png?sticker=beat", "Sticker"),
  ("https://cdn.hopenity.com/x/upload-1.mp4", "🎬 Video"),
  ("https://cdn.hopenity.com/x/upload-1.m4a", "🎤 Voice message"),
  ("https://cdn.hopenity.com/x/blob", "📎 Attachment"),
  ("https://cdn.hopenity.com/d.pdf#hcfile=1&n=My%20Report.pdf&s=48213", "📎 My Report.pdf"),
  (#"{"hcPoll":1,"q":"Lunch?","o":["a","b"]}"#, "📊 Lunch?"),
  (#"__hopechat_post__:{"postId":"1"}"#, "📝 Shared a post"),
  (#"__hopechat_media__:{"kind":"voice","url":"https://x/a"}"#, "🎤 Voice message"),
  (#"JSON:{"type":"donation_request"}"#, "💝 Donation request"),
  ("https://example.com/article", "https://example.com/article"),
  ("see https://cdn.hopenity.com/a.jpg", "see https://cdn.hopenity.com/a.jpg"),
  ("hello", "hello"),
] {
  check("preview label: \(label)", NotificationService.previewText(wire) == label)
}
func banner(_ info: [AnyHashable: Any], previews: Bool, body: String) -> String {
  let c = UNMutableNotificationContent()
  c.body = body
  NotificationService.applyPreview(c, userInfo: info, previews: previews, localUserId: "", bn: false)
  return c.body
}
check("previews off hides plaintext",
      banner(["type": "MESSAGE", "chatId": "5"], previews: false, body: "see you") == "New message")
check("previews off never decrypts", banner(grpInfo, previews: false, body: "🔒 New message") == "New message")
check("previews on decrypts a group", banner(grpInfo, previews: true, body: "🔒 New message") == msg)
var named = grpInfo
named["is_group"] = "true"
named["sender_name"] = "Asha"
check("a group preview names the sender", banner(named, previews: true, body: "x") == "Asha: \(msg)")
check("unreadable keeps the placeholder",
      banner(["type": "MESSAGE", "chatId": "5", "cipher": "HC2:abc"], previews: true, body: "🔒 New message") == "🔒 New message")
check("other types untouched", banner(["type": "OFFICIAL_UPDATE"], previews: false, body: "News") == "News")
exit(failed == 0 ? 0 : 1)
