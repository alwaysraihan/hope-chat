package com.hopechat

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.module.annotations.ReactModule
import java.io.File
import java.io.RandomAccessFile
import java.security.KeyStore
import java.security.SecureRandom
import java.util.concurrent.Executors
import javax.crypto.AEADBadTagException
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Encrypts chat files, and keeps the key that locks the app's message-key stores. iOS twin: HopeChatSecure.swift. */
@ReactModule(name = HopeChatSecureModule.NAME)
class HopeChatSecureModule(private val context: ReactApplicationContext) : ReactContextBaseJavaModule(context) {
  companion object {
    const val NAME = "HopeChatSecure"
    private const val ALIAS = "hopechat-store-key-v1"
    private val worker = Executors.newSingleThreadExecutor()
    private val lock = Any()
  }

  override fun getName() = NAME

  @ReactMethod
  fun encryptFile(from: String, to: String, key: String, promise: Promise) =
    perform(key, promise) { HopeChatFileCrypto.encrypt(File(from), File(to), it) }

  @ReactMethod
  fun decryptFile(from: String, to: String, key: String, promise: Promise) =
    perform(key, promise) { HopeChatFileCrypto.decrypt(File(from), File(to), it) }

  /** Part of a file as base64, and its counterpart. */
  @ReactMethod
  fun readPart(path: String, at: Double, length: Double, promise: Promise) = part(promise) {
    RandomAccessFile(path, "r").use { file ->
      file.seek(at.toLong())
      val bytes = ByteArray(minOf(length.toLong(), maxOf(0L, file.length() - at.toLong())).toInt())
      file.readFully(bytes)
      Base64.encodeToString(bytes, Base64.NO_WRAP)
    }
  }

  @ReactMethod
  fun writePart(path: String, at: Double, data: String, promise: Promise) = part(promise) {
    RandomAccessFile(path, "rw").use { file ->
      file.seek(at.toLong())
      file.write(Base64.decode(data, Base64.DEFAULT))
      true
    }
  }

  @ReactMethod(isBlockingSynchronousMethod = true)
  fun curveShared(priv: String, pub: String): String =
    try {
      val secret = HopeChatCurve.shared(Base64.decode(priv, Base64.DEFAULT), Base64.decode(pub, Base64.DEFAULT))
      Base64.encodeToString(secret, Base64.NO_WRAP)
    } catch (e: Exception) {
      ""
    }

  /** 1 valid, 0 not valid, -1 not available on this Android version. */
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun curveVerify(signature: String, message: String, pub: String): Double =
    try {
      val ok = HopeChatCurve.verify(
        Base64.decode(signature, Base64.DEFAULT), Base64.decode(message, Base64.DEFAULT), Base64.decode(pub, Base64.DEFAULT))
      if (ok) 1.0 else 0.0
    } catch (e: Exception) {
      -1.0
    }

  /** PBKDF2-HMAC-SHA256, 32 bytes, base64. */
  @ReactMethod
  fun stretch(secret: String, salt: String, rounds: Double, promise: Promise) = part(promise) {
    val out = HopeChatFileCrypto.stretch(secret, Base64.decode(salt, Base64.DEFAULT), rounds.toInt())
    Base64.encodeToString(out, Base64.NO_WRAP)
  }

  private fun part(promise: Promise, work: () -> Any) {
    worker.execute {
      try {
        promise.resolve(work())
      } catch (e: Throwable) {
        promise.reject("file_part", "file_part")
      }
    }
  }

  private fun perform(key: String, promise: Promise, work: (ByteArray) -> Unit) {
    worker.execute {
      try {
        val raw = Base64.decode(key, Base64.DEFAULT)
        require(raw.size == 32)
        work(raw)
        promise.resolve(true)
      } catch (e: Throwable) {
        promise.reject("file_crypto", "file_crypto")
      }
    }
  }

  /**
   * 32 random characters, stored encrypted by a key that never leaves the Android Keystore. Made on first use.
   * "" when the keystore cannot be read right now; the caller must not treat that as "no key yet".
   */
  @ReactMethod(isBlockingSynchronousMethod = true)
  fun storeKey(): String = synchronized(lock) {
    try {
      val prefs = context.getSharedPreferences(ALIAS, Context.MODE_PRIVATE)
      prefs.getString("key", null)?.let { saved ->
        val wrap = wrappingKey(false)
        // Null or a failed tag: the Keystore was reset and the saved key can never be read again, so a new one is made.
        if (wrap != null) {
          val raw = Base64.decode(saved, Base64.NO_WRAP)
          val cipher = Cipher.getInstance("AES/GCM/NoPadding")
          cipher.init(Cipher.DECRYPT_MODE, wrap, GCMParameterSpec(128, raw, 0, 12))
          try {
            return String(cipher.doFinal(raw, 12, raw.size - 12), Charsets.US_ASCII)
          } catch (_: AEADBadTagException) {
          }
        }
      }
      val fresh = Base64.encodeToString(ByteArray(24).also { SecureRandom().nextBytes(it) }, Base64.NO_WRAP)
      val cipher = Cipher.getInstance("AES/GCM/NoPadding")
      cipher.init(Cipher.ENCRYPT_MODE, wrappingKey(true))
      val sealed = cipher.iv + cipher.doFinal(fresh.toByteArray(Charsets.US_ASCII))
      if (prefs.edit().putString("key", Base64.encodeToString(sealed, Base64.NO_WRAP)).commit()) fresh else ""
    } catch (e: Throwable) {
      ""
    }
  }

  private fun wrappingKey(create: Boolean): SecretKey? {
    val store = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
    (store.getKey(ALIAS, null) as? SecretKey)?.let { return it }
    if (!create) return null
    return KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore").run {
      init(
        KeyGenParameterSpec.Builder(ALIAS, KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
          .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
          .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
          .setKeySize(256)
          .build(),
      )
      generateKey()
    }
  }
}
