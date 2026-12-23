package com.hopechat;

import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PublicKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.security.spec.X509EncodedKeySpec;
import javax.crypto.KeyAgreement;

/**
 * X25519 and Ed25519 from the phone's own crypto library (Android 13 and later; before that these calls throw and the app
 * uses its JavaScript version). iPhone twin: HopeChatCurve in HopeChatSecure.swift. Plain Java: scripts/check-file-crypto.sh
 * tests it on a computer.
 */
public final class HopeChatCurve {
  private static final byte[] PRIVATE = hex("302e020100300506032b656e04220420");
  private static final byte[] PUBLIC = hex("302a300506032b656e032100");
  private static final byte[] VERIFY = hex("302a300506032b6570032100");

  private HopeChatCurve() {}

  public static byte[] shared(byte[] priv, byte[] pub) throws GeneralSecurityException {
    if (priv.length != 32 || pub.length != 32) throw new GeneralSecurityException("size");
    KeyFactory keys = KeyFactory.getInstance("X25519");
    KeyAgreement dh = KeyAgreement.getInstance("X25519");
    dh.init(keys.generatePrivate(new PKCS8EncodedKeySpec(join(PRIVATE, priv))));
    dh.doPhase(keys.generatePublic(new X509EncodedKeySpec(join(PUBLIC, pub))), true);
    return dh.generateSecret();
  }

  public static boolean verify(byte[] signature, byte[] message, byte[] pub) throws GeneralSecurityException {
    if (signature.length != 64 || pub.length != 32) return false;
    PublicKey key = KeyFactory.getInstance("Ed25519").generatePublic(new X509EncodedKeySpec(join(VERIFY, pub)));
    Signature check = Signature.getInstance("Ed25519");
    check.initVerify(key);
    check.update(message);
    return check.verify(signature);
  }

  private static byte[] join(byte[] a, byte[] b) {
    byte[] out = java.util.Arrays.copyOf(a, a.length + b.length);
    System.arraycopy(b, 0, out, a.length, b.length);
    return out;
  }

  private static byte[] hex(String s) {
    byte[] out = new byte[s.length() / 2];
    for (int i = 0; i < out.length; i++) out[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
    return out;
  }
}
