import CryptoKit
import Foundation

/// Swift port of src/services/e2ee/conversationCrypto.ts (HC1) and
/// groupConversationCrypto.ts (HCG1). Must stay byte-identical to the JS.
/// Nothing here logs; message text and keys never leave memory.
enum HopeChatCrypto {
  static let dmPrefix = "HC1:"
  static let groupPrefix = "HCG1:"
  private static let salt = Data("hopechat-hkdf-salt-v1".utf8)

  // MARK: Key derivation

  /// JS: normalizeChatUserId(id) || id  (String(id).trim())
  private static func normalize(_ id: String) -> String {
    let t = id.trimmingCharacters(in: .whitespacesAndNewlines)
    return t.isEmpty ? id : t
  }

  /// JS compares strings by UTF-16 code units.
  private static func jsLess(_ a: String, _ b: String) -> Bool {
    return a.utf16.lexicographicallyPrecedes(b.utf16)
  }

  private static func hkdf(_ ikmString: String, info: String) -> SymmetricKey {
    let ikm = Data(SHA256.hash(data: Data(ikmString.utf8)))
    return HKDF<SHA256>.deriveKey(
      inputKeyMaterial: SymmetricKey(data: ikm),
      salt: salt,
      info: Data(info.utf8),
      outputByteCount: 32)
  }

  /// deriveConversationMessageKey(local, peer, conversationId)
  static func dmKey(localUserId: String, peerUserId: String, conversationId: String) -> SymmetricKey {
    let na = normalize(localUserId)
    let nb = normalize(peerUserId)
    let (x, y) = jsLess(na, nb) ? (na, nb) : (nb, na)
    return hkdf("hopechat-e2ee-v1|\(x)|\(y)|\(conversationId)", info: "hopechat-msg-v1")
  }

  /// deriveStableGroupKey(groupId)
  static func stableGroupKey(groupId: String) -> SymmetricKey {
    return hkdf("hopechat-group-e2ee-v2|\(groupId)", info: "hopechat-group-msg-v2")
  }

  // MARK: XChaCha20-Poly1305

  private static func rotl(_ v: UInt32, _ n: UInt32) -> UInt32 { (v << n) | (v >> (32 - n)) }

  private static func quarter(_ s: inout [UInt32], _ a: Int, _ b: Int, _ c: Int, _ d: Int) {
    s[a] = s[a] &+ s[b]; s[d] = rotl(s[d] ^ s[a], 16)
    s[c] = s[c] &+ s[d]; s[b] = rotl(s[b] ^ s[c], 12)
    s[a] = s[a] &+ s[b]; s[d] = rotl(s[d] ^ s[a], 8)
    s[c] = s[c] &+ s[d]; s[b] = rotl(s[b] ^ s[c], 7)
  }

  private static func le32(_ d: [UInt8], _ o: Int) -> UInt32 {
    UInt32(d[o]) | UInt32(d[o + 1]) << 8 | UInt32(d[o + 2]) << 16 | UInt32(d[o + 3]) << 24
  }

  /// HChaCha20 subkey derivation (32-byte key, 16-byte nonce prefix).
  private static func hChaCha20(key: [UInt8], nonce16: [UInt8]) -> [UInt8] {
    var s: [UInt32] = [0x6170_7865, 0x3320_646e, 0x7962_2d32, 0x6b20_6574]
    for i in 0..<8 { s.append(le32(key, i * 4)) }
    for i in 0..<4 { s.append(le32(nonce16, i * 4)) }
    for _ in 0..<10 {
      quarter(&s, 0, 4, 8, 12); quarter(&s, 1, 5, 9, 13)
      quarter(&s, 2, 6, 10, 14); quarter(&s, 3, 7, 11, 15)
      quarter(&s, 0, 5, 10, 15); quarter(&s, 1, 6, 11, 12)
      quarter(&s, 2, 7, 8, 13); quarter(&s, 3, 4, 9, 14)
    }
    var out = [UInt8]()
    for i in [0, 1, 2, 3, 12, 13, 14, 15] {
      let w = s[i]
      out.append(contentsOf: [UInt8(w & 0xff), UInt8((w >> 8) & 0xff), UInt8((w >> 16) & 0xff), UInt8(w >> 24)])
    }
    return out
  }

  /// raw = nonce24 || ciphertext || tag16 ; returns nil on any failure.
  static func xchachaOpen(raw: [UInt8], key: SymmetricKey) -> Data? {
    guard raw.count >= 24 + 16 else { return nil }
    let keyBytes = key.withUnsafeBytes { [UInt8]($0) }
    let sub = hChaCha20(key: keyBytes, nonce16: Array(raw[0..<16]))
    let nonce12 = Data([0, 0, 0, 0] + raw[16..<24])
    let body = Array(raw[24...])
    do {
      let box = try ChaChaPoly.SealedBox(
        nonce: ChaChaPoly.Nonce(data: nonce12),
        ciphertext: Data(body[0..<(body.count - 16)]),
        tag: Data(body[(body.count - 16)...]))
      return try ChaChaPoly.open(box, using: SymmetricKey(data: sub))
    } catch {
      return nil
    }
  }

  private static func open(wire: String, prefix: String, key: SymmetricKey) -> String? {
    guard wire.hasPrefix(prefix),
      let data = Data(base64Encoded: String(wire.dropFirst(prefix.count)))
    else { return nil }
    guard let plain = xchachaOpen(raw: [UInt8](data), key: key) else { return nil }
    return String(decoding: plain, as: UTF8.self)
  }

  static func decryptDM(wire: String, localUserId: String, peerUserId: String, chatId: String) -> String? {
    return open(wire: wire, prefix: dmPrefix, key: dmKey(localUserId: localUserId, peerUserId: peerUserId, conversationId: chatId))
  }

  static func decryptGroup(wire: String, groupId: String) -> String? {
    return open(wire: wire, prefix: groupPrefix, key: stableGroupKey(groupId: groupId))
  }
}
