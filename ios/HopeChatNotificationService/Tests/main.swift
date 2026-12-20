// Run: ios/HopeChatNotificationService/Tests/run.sh
// Vectors were produced by the JS implementation (conversationCrypto.ts /
// groupConversationCrypto.ts logic): see key hex + wire strings below.
import Foundation
import CryptoKit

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
exit(failed == 0 ? 0 : 1)
