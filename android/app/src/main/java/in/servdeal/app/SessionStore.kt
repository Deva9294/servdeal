package com.servdeal.app

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

/**
 * Encrypted local storage for the native app's existing API session.
 * Tokens are removed only when the user explicitly logs out or the API
 * confirms that the saved access token is no longer valid.
 */
object SessionStore {
    @Volatile private var preferences: android.content.SharedPreferences? = null

    fun initialize(context: Context) {
        if (preferences != null) return
        synchronized(this) {
            if (preferences == null) {
                val masterKey = MasterKey.Builder(context.applicationContext)
                    .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                    .build()
                preferences = EncryptedSharedPreferences.create(
                    context.applicationContext,
                    "servdeal_secure_session",
                    masterKey,
                    EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                    EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
                )
            }
        }
    }

    fun accessToken(): String? = preferences?.getString("access_token", null)
    fun refreshToken(): String? = preferences?.getString("refresh_token", null)

    fun save(accessToken: String, refreshToken: String?) {
        preferences?.edit()
            ?.putString("access_token", accessToken)
            ?.putString("refresh_token", refreshToken)
            ?.apply()
    }

    fun clear() {
        preferences?.edit()?.clear()?.apply()
    }
}
