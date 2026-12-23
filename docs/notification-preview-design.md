# Message previews in notifications for HC2 / HCG2

> **Changed 2026-12-23:** previews are on unless turned off, and HC2/HCG2 messages are shown too. Android opens them with the
> app's own code; iOS reads them from an encrypted copy of the receiving keys (`src/services/notifications/nseKeys.ts`,
> `HopeChatRatchet.swift`) without moving any session. Check with `sh scripts/check-nse-ratchet.sh`. Where the text below
> disagrees, this note wins.

## Today

| Envelope | iOS, app closed (Notification Service Extension) | Android, app closed (FCM handler + notifee) |
|---|---|---|
| HC1 (old 1:1) | decrypted | decrypted |
| HCG1 (old group) | decrypted with the stable group key | decrypted, also with cached member lists |
| HC2 (1:1 ratchet) | "New message" | cached plaintext only, else "New message" |
| HCG2 (sender keys) | "New message" | cached plaintext only, else "New message" |

This all applies only with Settings > Notifications > "Show previews" on (off by default). Locked and hidden chats always show "New message".

HC1 and HCG1 keys derive from user and group ids that the server knows, so decrypting them outside the app exposes nothing new. HC2 and HCG2 are different: their keys exist only on the devices, and reading a message advances a chain.

## Why the extension must not just run the ratchet

- Session state, sender-key chains and cached plaintext are MMKV files in the app's private sandbox. The extension cannot open them.
- A message key is used once. Two processes advancing the same state without a shared lock can write stale state back, after which the session never decrypts again.
- iOS may kill the extension at any moment (about 30 s of time, little memory). A kill between "key consumed" and "state saved" loses the message.
- The first message of an HC2 session also needs the identity key and prekeys, so the extension would need almost all key material.

## Options

### A. Sealed preview to a per-device notification key (recommended)

Each device creates an X25519 key pair used only for previews and publishes the public half in its key bundle. The sender adds, next to the normal envelope, a short preview (about 120 characters, the label produced by `notificationPreviewText` for media) sealed to each recipient device: ephemeral X25519, HKDF, XChaCha20-Poly1305. The extension or FCM handler opens only that. Ratchet and sender-key state are never touched.

- iOS: private key in the keychain, `AfterFirstUnlockThisDeviceOnly`, in an access group shared by the app and the extension (new keychain-sharing entitlement on both targets). CryptoKit has X25519, HKDF and ChaChaPoly, and the XChaCha code is already in `HopeChatCrypto.swift`.
- Android: the FCM handler runs in the app's process. Wrap the key with a Keystore-backed store (`react-native-keychain` is already a dependency).
- Sender authenticity: an anonymous sealed box does not prove who wrote it, so a malicious server could forge a banner. Mix a static-static X25519 secret (sender identity key with recipient notification key) into the HKDF, and bind chat id, message id and sender id as associated data.
- Privacy: no forward secrecy for previews. Someone who steals the notification private key and has recorded pushes can read those previews, not the rest of the history. Rotate the key (for example monthly, keeping the previous one for a few days) and delete it on logout.
- Metadata: the server sees an extra blob whose size follows the preview length. Pad to fixed sizes.
- Cost: bundle field and fan-out in the backend, a `preview` field on send that is pushed but not stored, app changes, extension code. Senders on old versions simply produce no preview.
- Size: see "Push size limit". In groups, send each recipient only their own entries.

A variant for groups: one preview key per group, delivered with the sender key. Smaller pushes, but every member device then holds a long-lived shared key, and it must rotate when someone leaves. Prefer per device until payload size forces this.

### B. Decrypt in the extension with a shared, locked ratchet store

Move sessions, sender keys and identity keys into the app group (encrypted, key in a shared keychain group) and guard every read-modify-write with a cross-process file lock. The extension needs a Swift port of X3DH, the Double Ratchet and sender keys, byte-compatible with the JS.

- Real previews with no protocol or server change.
- High risk: a second implementation of the ratchet, lock bugs or a killed extension corrupt sessions permanently, a migration of live key material, and a bigger attack surface in a process that handles untrusted pushes.

### C. Peek without saving

The extension derives the message key from a copy of the state and writes nothing. State cannot be corrupted, but it still needs B's shared key storage and Swift port, and it can read a stale copy while the app is writing. It fails more often when several messages are waiting.

### D. Silent push that wakes the app

The app decrypts in its own process with its own state. iOS throttles background pushes and drops them for force-quit apps, so previews would be unreliable. On Android this is possible today in the FCM handler, but it would have to share one serialized queue with the chat thread so both never advance a session at once. Worth considering as an Android-only step only after that queue exists and is tested.

## Recommendation

Build A. It gives reliable previews on both platforms, keeps ratchet state where it is, and its worst case is exposure of short previews only. Reject B unless the ratchet is ever moved to a shared native library used by both the app and the extension.

Order of work: backend bundle field and pass-through; app publishes the key and senders attach previews; extension and Android handler open them; turn on once most installs publish a key. Until then, and on any failure, "New message" stays.

Needs a decision before building: whether a preview without forward secrecy is acceptable for this product, and a security review of the sealing format.

## Push size limit

APNs and FCM data messages are limited to about 4 KB. The backend currently copies the whole envelope into `data.cipher`, so a long message (or an HC2 envelope with several device copies) can make the push fail altogether. The backend should leave `cipher` out when it would push the payload near the limit; the banner then says "New message". This is needed with or without the work above.
