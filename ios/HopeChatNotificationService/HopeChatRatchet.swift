import CryptoKit
import Foundation

/// Reads one HC2 (1:1) or HCG2 (group) message from a COPY of the app's
/// receiving keys. Everything happens in memory and nothing is written back, so
/// the app's own sessions never move. Mirrors, for reading only:
///   doubleRatchet.ts ratchetDecrypt, x3dh.ts acceptSession, senderKey.ts
///   decryptGroupMessage and secureMessaging.ts decryptIncoming.
/// Must stay byte-identical to the JS. Never logs.
enum HopeChatRatchet {
  struct Keys: Decodable {
    struct Session: Decodable {
      let rootKey: String
      let dhPriv: String
      let peerDhPub: String?
      let recvChain: String?
      let recvCount: Int
    }
    struct Chain: Decodable {
      let chain: String
      let n: Int
    }
    let v: Int
    let device: String
    let identity: String
    let spkId: Int
    let spk: String
    let otp: [String: String]
    let dm: [String: Session]
    let origin: [String: String]
    let group: [String: Chain]
  }

  private struct Header: Decodable {
    let dh: String
    let n: Int
  }
  private struct Start: Decodable {
    let identityKey: String
    let ephemeralKey: String
    let signedPreKeyId: Int
    let oneTimePreKeyId: Int?
    let deviceId: String
  }
  private struct Sealed: Decodable {
    let h: Header
    let x: Start?
    let b: String
  }
  private struct Envelope: Decodable {
    let h: Header?
    let x: Start?
    let b: String?
    let m: [String: Sealed]?
    let d: String?
  }
  private struct GroupEnvelope: Decodable {
    let k: String
    let s: String
    let n: Int
    let b: String
  }

  private static let dmPrefix = "HC2:"
  private static let groupPrefix = "HCG2:"
  /// Same limits as the JS: a hostile counter must not spin the CPU.
  private static let maxSkip = 1000
  private static let maxForward = 2000

  static func handles(_ wire: String) -> Bool { wire.hasPrefix(dmPrefix) || wire.hasPrefix(groupPrefix) }

  /// The text, or nil when the copy cannot open it.
  static func peek(wire: String, chatId: String, senderUserId: String, keys data: Data) -> String? {
    guard let keys = try? JSONDecoder().decode(Keys.self, from: data), keys.v == 1 else { return nil }
    if wire.hasPrefix(groupPrefix) { return group(wire, chatId, senderUserId, keys) }
    return direct(wire, chatId, keys)
  }

  // MARK: Group

  private static func group(_ wire: String, _ groupId: String, _ sender: String, _ keys: Keys) -> String? {
    guard let env: GroupEnvelope = decode(wire, groupPrefix) else { return nil }
    // A member cannot repost another member's message as their own.
    guard sender.isEmpty || env.s == sender else { return nil }
    guard let state = keys.group["\(groupId):\(env.s):\(env.k)"], var chain = Data(base64Encoded: state.chain),
      env.n >= state.n, env.n - state.n <= maxForward
    else { return nil }
    for _ in state.n..<env.n { chain = mac(chain, 2) }
    return open(env.b, mac(chain, 1))
  }

  // MARK: 1:1

  private static func direct(_ wire: String, _ chatId: String, _ keys: Keys) -> String? {
    guard let env: Envelope = decode(wire, dmPrefix) else { return nil }
    let mine: Sealed
    if let copies = env.m {
      guard let copy = copies[keys.device] else { return nil }  // sealed for another device
      mine = copy
    } else if let h = env.h, let b = env.b {
      mine = Sealed(h: h, x: env.x, b: b)
    } else {
      return nil
    }

    let from = mine.x?.deviceId ?? env.d ?? ""
    let slot = "\(chatId):\(from)"
    let existing = keys.dm[slot]
    if let s = existing, let text = read(s, mine) { return text }
    // No session, or a new one from the sender. The header our session already
    // came from can only be a replay.
    guard let x = mine.x, existing == nil || keys.origin[slot] != x.ephemeralKey,
      let secret = accept(x, keys)
    else { return nil }
    let fresh = Keys.Session(rootKey: secret.base64EncodedString(), dhPriv: keys.spk, peerDhPub: nil,
                             recvChain: nil, recvCount: 0)
    return read(fresh, mine)
  }

  private static func read(_ s: Keys.Session, _ msg: Sealed) -> String? {
    var chain: Data
    var count: Int
    if msg.h.dh == s.peerDhPub {
      guard let raw = s.recvChain, let c = Data(base64Encoded: raw) else { return nil }
      chain = c
      count = s.recvCount
    } else {
      guard let root = Data(base64Encoded: s.rootKey), let priv = Data(base64Encoded: s.dhPriv),
        let pub = Data(base64Encoded: msg.h.dh), let shared = dh(priv, pub)
      else { return nil }
      let out = hkdf(shared, salt: root, info: "hopechat-ratchet-root", length: 64)
      chain = Data(out.suffix(32))
      count = 0
    }
    guard msg.h.n >= count, msg.h.n - count <= maxSkip else { return nil }
    while count < msg.h.n {
      chain = mac(chain, 2)
      count += 1
    }
    return open(msg.b, mac(chain, 1))
  }

  private static func accept(_ x: Start, _ keys: Keys) -> Data? {
    guard x.signedPreKeyId == keys.spkId, let spk = Data(base64Encoded: keys.spk),
      let identity = Data(base64Encoded: keys.identity), let peer = Data(base64Encoded: x.identityKey),
      let ephemeral = Data(base64Encoded: x.ephemeralKey),
      let a = dh(spk, peer), let b = dh(identity, ephemeral), let c = dh(spk, ephemeral)
    else { return nil }
    var ikm = Data(repeating: 0xff, count: 32) + a + b + c
    if let id = x.oneTimePreKeyId {
      guard let raw = keys.otp[String(id)], let priv = Data(base64Encoded: raw), let d = dh(priv, ephemeral)
      else { return nil }
      ikm += d
    }
    return hkdf(ikm, salt: Data("hopechat-x3dh-v2".utf8), info: "session", length: 32)
  }

  // MARK: Primitives

  private static func decode<T: Decodable>(_ wire: String, _ prefix: String) -> T? {
    guard let json = Data(base64Encoded: String(wire.dropFirst(prefix.count))) else { return nil }
    return try? JSONDecoder().decode(T.self, from: json)
  }

  private static func dh(_ priv: Data, _ pub: Data) -> Data? {
    guard let k = try? Curve25519.KeyAgreement.PrivateKey(rawRepresentation: priv),
      let p = try? Curve25519.KeyAgreement.PublicKey(rawRepresentation: pub),
      let s = try? k.sharedSecretFromKeyAgreement(with: p)
    else { return nil }
    return s.withUnsafeBytes { Data($0) }
  }

  private static func hkdf(_ ikm: Data, salt: Data, info: String, length: Int) -> Data {
    HKDF<SHA256>.deriveKey(inputKeyMaterial: SymmetricKey(data: ikm), salt: salt, info: Data(info.utf8),
                           outputByteCount: length).withUnsafeBytes { Data($0) }
  }

  /// Chain step: 1 = this message's key, 2 = the next chain key.
  private static func mac(_ key: Data, _ step: UInt8) -> Data {
    Data(HMAC<SHA256>.authenticationCode(for: Data([step]), using: SymmetricKey(data: key)))
  }

  private static func open(_ body: String, _ key: Data) -> String? {
    guard let raw = Data(base64Encoded: body),
      let plain = HopeChatCrypto.xchachaOpen(raw: [UInt8](raw), key: SymmetricKey(data: key))
    else { return nil }
    return String(decoding: plain, as: UTF8.self)
  }
}
