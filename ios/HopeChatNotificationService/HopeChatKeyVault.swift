import CryptoKit
import Foundation
import Security

/// The copy of the app's receiving keys that the notification extension reads
/// (what is in it, and why it is read-only: src/services/notifications/nseKeys.ts).
///
/// The file sits in the App Group, encrypted with a random key held in the
/// keychain under the same group: this phone only, never backed up, and readable
/// only after the first unlock. Compiled into the app (writes) and the
/// extension (reads). Never logs.
@objc(HopeChatKeyVault)
final class HopeChatKeyVault: NSObject {
  private static let appGroup = "group.com.hopenity.shared"
  private static let fileName = "hopechat-nse-keys-v1.bin"
  private static let account = "hopechat-nse-keys-v1"
  /// Saves and clears run in the order JS asked for them.
  private static let queue = DispatchQueue(label: "com.hopechat.keyvault")

  @objc static func requiresMainQueueSetup() -> Bool { return false }

  @objc(save:) func save(_ json: String) {
    HopeChatKeyVault.queue.async { HopeChatKeyVault.store(Data(json.utf8)) }
  }

  @objc func clear() {
    HopeChatKeyVault.queue.async { HopeChatKeyVault.erase() }
  }

  static func load() -> Data? {
    guard let file = fileURL(), let key = storedKey(), let raw = try? Data(contentsOf: file),
      let box = try? ChaChaPoly.SealedBox(combined: raw)
    else { return nil }
    return try? ChaChaPoly.open(box, using: key)
  }

  private static func store(_ plain: Data) {
    guard var file = fileURL(), let key = storedKey() ?? newKey(),
      let sealed = try? ChaChaPoly.seal(plain, using: key).combined
    else { return }
    do {
      try sealed.write(to: file, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
      var values = URLResourceValues()
      values.isExcludedFromBackup = true
      try? file.setResourceValues(values)
    } catch {
      // The banner falls back to "New message".
    }
  }

  private static func erase() {
    if let file = fileURL() { try? FileManager.default.removeItem(at: file) }
    SecItemDelete(query() as CFDictionary)
  }

  private static func fileURL() -> URL? {
    FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)?
      .appendingPathComponent(fileName)
  }

  /// An App Group is also a keychain access group, so app and extension share it.
  private static func query() -> [CFString: Any] {
    [kSecClass: kSecClassGenericPassword, kSecAttrService: account, kSecAttrAccount: account,
     kSecAttrAccessGroup: appGroup]
  }

  private static func storedKey() -> SymmetricKey? {
    var q = query()
    q[kSecReturnData] = true
    q[kSecMatchLimit] = kSecMatchLimitOne
    var out: CFTypeRef?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data,
      data.count == 32
    else { return nil }
    return SymmetricKey(data: data)
  }

  private static func newKey() -> SymmetricKey? {
    let key = SymmetricKey(size: .bits256)
    var q = query()
    q[kSecValueData] = key.withUnsafeBytes { Data($0) }
    q[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
    return SecItemAdd(q as CFDictionary, nil) == errSecSuccess ? key : nil
  }
}
