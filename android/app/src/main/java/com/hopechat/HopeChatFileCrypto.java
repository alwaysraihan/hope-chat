package com.hopechat;

import java.io.BufferedOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.util.Arrays;
import javax.crypto.Cipher;
import javax.crypto.Mac;
import javax.crypto.ShortBufferException;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * Encrypted chat files, format "HCF1". The format is described in ios/hopeChat/HopeChatSecure.swift: keep the two in
 * step. Plain Java, no Android classes, so scripts/check-file-crypto.sh can test it on a computer.
 */
public final class HopeChatFileCrypto {
  private static final byte[] MAGIC = "HCF1".getBytes(StandardCharsets.US_ASCII);
  private static final int CHUNK = 1 << 20;
  private static final int TAG = 16;

  private HopeChatFileCrypto() {}

  public static void encrypt(File from, File to, byte[] key) throws Exception {
    run(from, to, key, Cipher.ENCRYPT_MODE);
  }

  public static void decrypt(File from, File to, byte[] key) throws Exception {
    run(from, to, key, Cipher.DECRYPT_MODE);
  }

  private static void run(File from, File to, byte[] key, int mode) throws Exception {
    boolean opening = mode == Cipher.DECRYPT_MODE;
    int size = opening ? CHUNK + TAG : CHUNK;
    File part = new File(to.getPath() + ".tmp");
    SecretKeySpec secret = new SecretKeySpec(key, "AES");
    try {
      try (InputStream in = new FileInputStream(from);
          OutputStream out = new BufferedOutputStream(new FileOutputStream(part))) {
        if (opening) {
          if (!Arrays.equals(read(in, MAGIC.length), MAGIC)) throw new IOException("damaged");
        } else {
          out.write(MAGIC);
        }
        byte[] current = read(in, size);
        for (int n = 0; ; n++) {
          byte[] next = read(in, size);
          boolean last = next.length == 0;
          byte[] nonce = ByteBuffer.allocate(12).put(new byte[7]).putInt(n).put((byte) (last ? 1 : 0)).array();
          Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
          cipher.init(mode, secret, new GCMParameterSpec(TAG * 8, nonce));
          out.write(cipher.doFinal(current));
          if (last) break;
          current = next;
        }
      }
      if (to.exists() && !to.delete()) throw new IOException("busy");
      if (!part.renameTo(to)) throw new IOException("rename");
    } finally {
      part.delete();
    }
  }

  /**
   * PBKDF2-HMAC-SHA256, 32 bytes. Written out over the UTF-8 bytes because the built-in version treats non-English
   * passphrases differently from iPhone, and is missing before Android 8.
   */
  public static byte[] stretch(String secret, byte[] salt, int rounds) throws GeneralSecurityException {
    Mac mac = Mac.getInstance("HmacSHA256");
    byte[] raw = secret.getBytes(StandardCharsets.UTF_8);
    mac.init(new SecretKeySpec(raw.length == 0 ? new byte[1] : raw, "HmacSHA256"));
    mac.update(salt);
    byte[] u = mac.doFinal(new byte[] {0, 0, 0, 1});
    byte[] out = u.clone();
    for (int i = 1; i < rounds; i++) {
      mac.update(u);
      try {
        mac.doFinal(u, 0);
      } catch (ShortBufferException e) {
        throw new GeneralSecurityException(e);
      }
      for (int j = 0; j < 32; j++) out[j] ^= u[j];
    }
    return out;
  }

  /** Up to `size` bytes; shorter only at the end of the file. */
  private static byte[] read(InputStream in, int size) throws IOException {
    byte[] buffer = new byte[size];
    int at = 0;
    while (at < size) {
      int got = in.read(buffer, at, size - at);
      if (got < 0) break;
      at += got;
    }
    return at == size ? buffer : Arrays.copyOf(buffer, at);
  }
}
