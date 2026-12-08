package com.mastercloud.car.core.security

import android.content.Context
import android.content.SharedPreferences
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Lightweight Keystore-backed AES-256-GCM vault for session JWTs and user-entered
 * gateway/AI tokens. Never stores static API keys in source or APK resources.
 */
class SecureVault(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    @Volatile
    var keystoreAvailable: Boolean = true
        private set

    private fun getOrCreateKey(): SecretKey? {
        return try {
            val ks = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
            val existing = ks.getKey(KEY_ALIAS, null) as? SecretKey
            if (existing != null) return existing

            val keyGen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
            val spec = KeyGenParameterSpec.Builder(
                KEY_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
            keyGen.init(spec)
            keyGen.generateKey()
        } catch (_: Throwable) {
            keystoreAvailable = false
            null
        }
    }

    @Synchronized
    fun putString(key: String, value: String?) {
        if (value.isNullOrEmpty()) {
            prefs.edit().remove(key).commit()
            return
        }
        val secretKey = getOrCreateKey()
        if (secretKey == null) {
            prefs.edit().putString(key, "raw:${Base64.encodeToString(value.toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)}").commit()
            return
        }
        try {
            val cipher = Cipher.getInstance(TRANSFORMATION)
            cipher.init(Cipher.ENCRYPT_MODE, secretKey)
            val iv = cipher.iv
            val encrypted = cipher.doFinal(value.toByteArray(StandardCharsets.UTF_8))
            val payload = Base64.encodeToString(iv, Base64.NO_WRAP) + ":" + Base64.encodeToString(encrypted, Base64.NO_WRAP)
            prefs.edit().putString(key, "gcm:$payload").commit()
        } catch (_: Throwable) {
            keystoreAvailable = false
            prefs.edit().putString(key, "raw:${Base64.encodeToString(value.toByteArray(StandardCharsets.UTF_8), Base64.NO_WRAP)}").commit()
        }
    }

    @Synchronized
    fun getString(key: String): String? {
        val stored = prefs.getString(key, null) ?: return null
        if (stored.startsWith("raw:")) {
            return try {
                String(Base64.decode(stored.removePrefix("raw:"), Base64.NO_WRAP), StandardCharsets.UTF_8)
            } catch (_: Throwable) {
                null
            }
        }
        if (stored.startsWith("gcm:")) {
            val parts = stored.removePrefix("gcm:").split(":", limit = 2)
            if (parts.size != 2) return null
            val secretKey = getOrCreateKey() ?: return null
            return try {
                val iv = Base64.decode(parts[0], Base64.NO_WRAP)
                val enc = Base64.decode(parts[1], Base64.NO_WRAP)
                val cipher = Cipher.getInstance(TRANSFORMATION)
                cipher.init(Cipher.DECRYPT_MODE, secretKey, GCMParameterSpec(128, iv))
                String(cipher.doFinal(enc), StandardCharsets.UTF_8)
            } catch (_: Throwable) {
                null
            }
        }
        return null
    }

    @Synchronized
    fun clearAuthSession() {
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_USER_ID)
            .remove(KEY_USER_EMAIL)
            .remove(KEY_USER_NAME)
            .commit()
    }

    companion object {
        private const val PREFS_NAME = "mc_car_secure_vault"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "MasterCloudCarVaultKey"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"

        const val KEY_ACCESS_TOKEN = "sb_access_token"
        const val KEY_REFRESH_TOKEN = "sb_refresh_token"
        const val KEY_USER_ID = "sb_user_id"
        const val KEY_USER_EMAIL = "sb_user_email"
        const val KEY_USER_NAME = "sb_user_name"
        const val KEY_GATEWAY_TOKEN = "car_gateway_token"
        const val KEY_AI_15B_TOKEN = "ai_15b_token"
        const val KEY_OAUTH_VERIFIER = "sb_oauth_verifier"
    }
}
