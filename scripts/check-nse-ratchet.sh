#!/bin/sh
# Checks that the iOS notification extension (Swift) reads exactly what the app (JS) writes.
# Needs a Mac with Xcode. Run from the project root: sh scripts/check-nse-ratchet.sh
set -e
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
NSE_VECTORS="$dir/vectors.json" npx jest src/services/notifications/__tests__/nseKeys.test.ts
cat > "$dir/main.swift" <<'SWIFT'
import Foundation
let raw = try Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1]))
let all = try JSONSerialization.jsonObject(with: raw) as! [[String: Any]]
var bad = 0
for v in all {
  let keys = try JSONSerialization.data(withJSONObject: v["keys"]!)
  let got = HopeChatRatchet.peek(wire: v["wire"] as! String, chatId: v["chatId"] as! String,
                                 senderUserId: v["sender"] as! String, keys: keys)
  let ok = got == (v["expect"] as? String)
  if !ok { bad += 1 }
  print(ok ? "ok  " : "FAIL", v["name"]!)
}
print("\(all.count - bad) of \(all.count) passed")
exit(bad == 0 && !all.isEmpty ? 0 : 1)
SWIFT
xcrun swiftc -o "$dir/check" "$dir/main.swift" ios/HopeChatNotificationService/HopeChatCrypto.swift \
  ios/HopeChatNotificationService/HopeChatRatchet.swift
"$dir/check" "$dir/vectors.json"
