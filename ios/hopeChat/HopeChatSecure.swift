import CommonCrypto
import CryptoKit
import Foundation
import Security

/// Encrypts chat files, and keeps the key that locks the app's message-key stores.
///
/// File format "HCF1", shared with HopeChatFileCrypto.java and src/services/e2ee/encryptedMedia.ts:
///   "HCF1", then for every 1 MiB of the file: AES-256-GCM ciphertext followed by its 16-byte tag.
///   Nonce: 7 zero bytes, chunk number (4 bytes, big endian), 1 for the last chunk or else 0.
/// Every file has its own random key, so counting nonces are safe. The number and the last-chunk mark make moved,
/// missing or cut-off chunks fail. Nothing is left at the destination unless every chunk checked out.
enum HopeChatFileCrypto {
  static let magic = Data("HCF1".utf8)
  static let chunk = 1 << 20
  enum Failure: Error { case unreadable, damaged }

  private static func nonce(_ n: UInt32, last: Bool) throws -> AES.GCM.Nonce {
    var d = Data(count: 7)
    withUnsafeBytes(of: n.bigEndian) { d.append(contentsOf: $0) }
    d.append(last ? 1 : 0)
    return try AES.GCM.Nonce(data: d)
  }

  static func encrypt(from: URL, to: URL, key: Data) throws {
    try run(from: from, to: to, size: chunk, expect: nil, header: magic) { data, n, last in
      let box = try AES.GCM.seal(data, using: SymmetricKey(data: key), nonce: try nonce(n, last: last))
      return box.ciphertext + box.tag
    }
  }

  static func decrypt(from: URL, to: URL, key: Data) throws {
    try run(from: from, to: to, size: chunk + 16, expect: magic, header: nil) { data, n, last in
      guard data.count >= 16 else { throw Failure.damaged }
      let box = try AES.GCM.SealedBox(
        nonce: try nonce(n, last: last), ciphertext: data.dropLast(16), tag: data.suffix(16))
      return try AES.GCM.open(box, using: SymmetricKey(data: key))
    }
  }

  /// PBKDF2-HMAC-SHA256, 32 bytes.
  static func stretch(_ secret: String, salt: Data, rounds: UInt32) -> Data? {
    let pw = Array(secret.utf8).map { CChar(bitPattern: $0) }
    var out = [UInt8](repeating: 0, count: 32)
    let ok = CCKeyDerivationPBKDF(
      CCPBKDFAlgorithm(kCCPBKDF2), pw, pw.count, Array(salt), salt.count,
      CCPseudoRandomAlgorithm(kCCPRFHmacAlgSHA256), rounds, &out, 32)
    return ok == kCCSuccess ? Data(out) : nil
  }

  private static func run(
    from: URL, to: URL, size: Int, expect: Data?, header: Data?, _ work: (Data, UInt32, Bool) throws -> Data
  ) throws {
    let fm = FileManager.default
    let input = try FileHandle(forReadingFrom: from)
    defer { try? input.close() }
    let part = to.appendingPathExtension("tmp")
    try? fm.removeItem(at: part)
    guard fm.createFile(atPath: part.path, contents: header) else { throw Failure.unreadable }
    do {
      let out = try FileHandle(forWritingTo: part)
      defer { try? out.close() }
      try out.seekToEnd()
      if let expect, try input.read(upToCount: expect.count) != expect { throw Failure.damaged }
      var current = try input.read(upToCount: size) ?? Data()
      var n: UInt32 = 0
      while true {
        let done: Bool = try autoreleasepool {
          let next = try input.read(upToCount: size) ?? Data()
          try out.write(contentsOf: work(current, n, next.isEmpty))
          current = next
          n += 1
          return next.isEmpty
        }
        if done { break }
      }
      try out.close()
      try? fm.removeItem(at: to)
      try fm.moveItem(at: part, to: to)
    } catch {
      try? fm.removeItem(at: part)
      throw error
    }
  }
}

@objc(HopeChatSecure)
final class HopeChatSecure: NSObject {
  private static let queue = DispatchQueue(label: "com.hopechat.filecrypto", qos: .userInitiated)
  private static let account = "hopechat-store-key-v1"

  @objc static func requiresMainQueueSetup() -> Bool { return false }

  @objc(encryptFile:to:key:resolver:rejecter:)
  func encryptFile(_ from: String, to: String, key: String, resolver resolve: @escaping (Any?) -> Void,
                   rejecter reject: @escaping (String?, String?, Error?) -> Void) {
    HopeChatSecure.perform(key, resolve, reject) {
      try HopeChatFileCrypto.encrypt(from: URL(fileURLWithPath: from), to: URL(fileURLWithPath: to), key: $0)
    }
  }

  @objc(decryptFile:to:key:resolver:rejecter:)
  func decryptFile(_ from: String, to: String, key: String, resolver resolve: @escaping (Any?) -> Void,
                   rejecter reject: @escaping (String?, String?, Error?) -> Void) {
    HopeChatSecure.perform(key, resolve, reject) {
      try HopeChatFileCrypto.decrypt(from: URL(fileURLWithPath: from), to: URL(fileURLWithPath: to), key: $0)
    }
  }

  /// Part of a file as base64, and its counterpart: react-native-fs cannot do this on the new architecture.
  @objc(readPart:at:length:resolver:rejecter:)
  func readPart(_ path: String, at: Double, length: Double, resolver resolve: @escaping (Any?) -> Void,
                rejecter reject: @escaping (String?, String?, Error?) -> Void) {
    HopeChatSecure.queue.async {
      do {
        let file = try FileHandle(forReadingFrom: URL(fileURLWithPath: path))
        defer { try? file.close() }
        try file.seek(toOffset: UInt64(at))
        resolve((try file.read(upToCount: Int(length)) ?? Data()).base64EncodedString())
      } catch { reject("file_part", "file_part", nil) }
    }
  }

  @objc(writePart:at:data:resolver:rejecter:)
  func writePart(_ path: String, at: Double, data: String, resolver resolve: @escaping (Any?) -> Void,
                 rejecter reject: @escaping (String?, String?, Error?) -> Void) {
    HopeChatSecure.queue.async {
      do {
        guard let bytes = Data(base64Encoded: data) else { throw HopeChatFileCrypto.Failure.unreadable }
        let file = try FileHandle(forWritingTo: URL(fileURLWithPath: path))
        defer { try? file.close() }
        try file.seek(toOffset: UInt64(at))
        try file.write(contentsOf: bytes)
        resolve(true)
      } catch { reject("file_part", "file_part", nil) }
    }
  }

  private static func perform(_ key: String, _ resolve: @escaping (Any?) -> Void,
                              _ reject: @escaping (String?, String?, Error?) -> Void, _ work: @escaping (Data) throws -> Void) {
    queue.async {
      guard let raw = Data(base64Encoded: key), raw.count == 32 else { return reject("bad_key", "bad_key", nil) }
      do {
        try work(raw)
        resolve(true)
      } catch { reject("file_crypto", "file_crypto", nil) }
    }
  }

  /// PBKDF2-HMAC-SHA256, 32 bytes, base64.
  @objc(stretch:salt:rounds:resolver:rejecter:)
  func stretch(_ secret: String, salt: String, rounds: Double, resolver resolve: @escaping (Any?) -> Void,
               rejecter reject: @escaping (String?, String?, Error?) -> Void) {
    HopeChatSecure.queue.async {
      guard let salt = Data(base64Encoded: salt), rounds >= 1,
            let out = HopeChatFileCrypto.stretch(secret, salt: salt, rounds: UInt32(rounds))
      else { return reject("stretch", "stretch", nil) }
      resolve(out.base64EncodedString())
    }
  }

  /// X25519 shared secret, base64; "" when refused. JS: src/services/e2ee/curve.ts.
  @objc(curveShared:pub:)
  func curveShared(_ priv: String, pub: String) -> String {
    guard let a = Data(base64Encoded: priv), let b = Data(base64Encoded: pub),
          let key = try? Curve25519.KeyAgreement.PrivateKey(rawRepresentation: a),
          let peer = try? Curve25519.KeyAgreement.PublicKey(rawRepresentation: b),
          let secret = try? key.sharedSecretFromKeyAgreement(with: peer)
    else { return "" }
    return secret.withUnsafeBytes { Data($0) }.base64EncodedString()
  }

  /// Ed25519: 1 valid, 0 not valid.
  @objc(curveVerify:message:pub:)
  func curveVerify(_ signature: String, message: String, pub: String) -> NSNumber {
    guard let sig = Data(base64Encoded: signature), let msg = Data(base64Encoded: message),
          let raw = Data(base64Encoded: pub), let key = try? Curve25519.Signing.PublicKey(rawRepresentation: raw)
    else { return 0 }
    return key.isValidSignature(sig, for: msg) ? 1 : 0
  }

  /// A key kept in iCloud Keychain, so it reaches this person's other Apple devices. With a value, saves it unless one is
  /// there already. Returns what is stored, or "".
  @objc(syncedKey:value:)
  func syncedKey(_ account: String, value: String) -> String {
    let query: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword, kSecAttrService: "hopechat-history-key",
      kSecAttrAccount: account, kSecAttrSynchronizable: true,
    ]
    func read() -> String {
      var q = query
      q[kSecReturnData] = true
      q[kSecMatchLimit] = kSecMatchLimitOne
      var out: CFTypeRef?
      guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let d = out as? Data else { return "" }
      return String(data: d, encoding: .utf8) ?? ""
    }
    let known = read()
    if !known.isEmpty || value.isEmpty { return known }
    var add = query
    add[kSecValueData] = Data(value.utf8)
    add[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlock
    SecItemAdd(add as CFDictionary, nil)
    return read()
  }

  /// 32 random characters from the keychain (this phone only, after its first unlock), made on first use.
  /// "" when the keychain cannot be read right now; the caller must not treat that as "no key yet".
  @objc func storeKey() -> String {
    let query: [CFString: Any] = [
      kSecClass: kSecClassGenericPassword, kSecAttrService: HopeChatSecure.account,
      kSecAttrAccount: HopeChatSecure.account,
    ]
    var read = query
    read[kSecReturnData] = true
    read[kSecMatchLimit] = kSecMatchLimitOne
    var out: CFTypeRef?
    let status = SecItemCopyMatching(read as CFDictionary, &out)
    if status == errSecSuccess, let data = out as? Data, let key = String(data: data, encoding: .utf8) { return key }
    guard status == errSecItemNotFound else { return "" }
    let key = SymmetricKey(size: .init(bitCount: 192)).withUnsafeBytes { Data($0) }.base64EncodedString()
    var add = query
    add[kSecValueData] = Data(key.utf8)
    add[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    return SecItemAdd(add as CFDictionary, nil) == errSecSuccess ? key : ""
  }
}
