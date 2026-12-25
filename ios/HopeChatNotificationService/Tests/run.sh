#!/bin/sh
# Compiles the extension's crypto with a JS-generated known vector and runs it.
set -e
cd "$(dirname "$0")"
out="$(mktemp -d)/nse-crypto-test"
swiftc -O ../HopeChatCrypto.swift ../HopeChatKeyVault.swift ../HopeChatRatchet.swift ../NotificationService.swift main.swift -o "$out"
"$out"
