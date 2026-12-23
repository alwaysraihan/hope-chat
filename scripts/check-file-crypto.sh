#!/bin/sh
# Checks that iPhone (Swift) and Android (Java) read each other's encrypted files, and that damaged files are refused.
# Needs a Mac with Xcode and a JDK. Run from the project root: sh scripts/check-file-crypto.sh
set -e
dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
cat > "$dir/main.swift" <<'SWIFT'
import Foundation
let a = CommandLine.arguments
let key = Data(repeating: 7, count: 32)
if a[1] == "pw" { print(HopeChatFileCrypto.stretch(a[2], salt: Data("salt-salt-salt-1".utf8), rounds: 100_000)!.base64EncodedString()); exit(0) }
do {
  let from = URL(fileURLWithPath: a[2]), to = URL(fileURLWithPath: a[3])
  if a[1] == "enc" { try HopeChatFileCrypto.encrypt(from: from, to: to, key: key) }
  else { try HopeChatFileCrypto.decrypt(from: from, to: to, key: key) }
} catch { exit(1) }
SWIFT
cat > "$dir/Main.java" <<'JAVA'
import com.hopechat.HopeChatFileCrypto;
import java.io.File;
public class Main {
  public static void main(String[] a) {
    byte[] key = new byte[32];
    java.util.Arrays.fill(key, (byte) 7);
    try {
      if (a[0].equals("curve")) {
        java.util.HexFormat h = java.util.HexFormat.of();
        byte[] nine = new byte[32]; nine[0] = 9;
        byte[] alice = h.parseHex("77076d0a7318a57d3c16c17251b26645df4c2f87ebc0992ab177fba51db92c2a");
        byte[] bobPub = h.parseHex("de9edb7d7b7dc1b4d35b61c2ece435373f8343c85b78674dadfc7e146f882b4f");
        String s = "4a5d9d5ba4ce2de1728e3bf480350f25e07e21c947d19e3376f09b3c1e161742";
        byte[] pk = h.parseHex("3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c");
        byte[] sig = h.parseHex("92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00");
        boolean ok = h.formatHex(com.hopechat.HopeChatCurve.shared(alice, bobPub)).equals(s)
            && h.formatHex(com.hopechat.HopeChatCurve.shared(alice, nine)).equals("8520f0098930a754748b7ddcb43ef75a0dbf3a0d26381af4eba4a98eaa9b4e6a")
            && com.hopechat.HopeChatCurve.verify(sig, new byte[] {0x72}, pk)
            && !com.hopechat.HopeChatCurve.verify(sig, new byte[] {0x73}, pk);
        System.exit(ok ? 0 : 1);
      }
      if (a[0].equals("pw")) {
        byte[] out = HopeChatFileCrypto.stretch(a[1], "salt-salt-salt-1".getBytes("UTF-8"), 100_000);
        System.out.println(java.util.Base64.getEncoder().encodeToString(out));
        return;
      }
      if (a[0].equals("enc")) HopeChatFileCrypto.encrypt(new File(a[1]), new File(a[2]), key);
      else HopeChatFileCrypto.decrypt(new File(a[1]), new File(a[2]), key);
    } catch (Exception e) { System.exit(1); }
  }
}
JAVA
xcrun swiftc -O -o "$dir/swift" "$dir/main.swift" ios/hopeChat/HopeChatSecure.swift
javac -d "$dir" "$dir/Main.java" android/app/src/main/java/com/hopechat/HopeChatFileCrypto.java \
  android/app/src/main/java/com/hopechat/HopeChatCurve.java
cd "$dir"
sw() { ./swift "$@"; }
jv() { java -cp . Main "$@"; }
for size in 0 1 1048575 1048576 1048577 5000000; do
  : > plain; [ $size -eq 0 ] || head -c $size /dev/urandom > plain
  sw enc plain s.enc; jv enc plain j.enc
  cmp s.enc j.enc; jv dec s.enc j.out; sw dec j.enc s.out
  cmp plain j.out; cmp plain s.out
  echo "ok   $size bytes, both ways"
done
refuse() { for t in sw jv; do rm -f x; if $t dec "$1" x || [ -e x ] || [ -e x.tmp ]; then echo "FAIL $2 ($t)"; exit 1; fi; done; echo "ok   refused: $2"; }
head -c 1048596 s.enc > cut; refuse cut "cut off at a chunk"
cp s.enc bit; printf 'X' | dd of=bit bs=1 seek=2000000 conv=notrunc 2>/dev/null; refuse bit "changed byte"
{ head -c 4 s.enc; tail -c +1048597 s.enc; } > drop; refuse drop "missing first chunk"
refuse plain "not an encrypted file"
for pw in "correct horse battery" "আমার গোপন বাক্য"; do
  want=$(python3 -c 'import hashlib,base64,sys; print(base64.b64encode(hashlib.pbkdf2_hmac("sha256", sys.argv[1].encode(), b"salt-salt-salt-1", 100000)).decode())' "$pw")
  [ "$(sw pw "$pw")" = "$want" ] && [ "$(java -Dfile.encoding=UTF-8 -Dsun.jnu.encoding=UTF-8 -cp . Main pw "$pw")" = "$want" ] || { echo "FAIL passphrase: $pw"; exit 1; }
  echo "ok   passphrase, same on both"
done
jv curve && echo "ok   Android key exchange and signatures (RFC 7748, RFC 8032)" || { echo "FAIL curve"; exit 1; }
