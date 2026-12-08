package com.phonecloner.app.auth

import android.content.Context
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey

class SecureStore(context: Context) {
    private val masterKey = MasterKey.Builder(context)
        .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
        .build()

    private val prefs = EncryptedSharedPreferences.create(
        context,
        "phonecloner_secure",
        masterKey,
        EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
        EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM,
    )

    var deviceId: String?
        get() = prefs.getString("device_id", null)
        set(value) { prefs.edit().putString("device_id", value).apply() }

    var sessionId: String?
        get() = prefs.getString("session_id", null)
        set(value) { prefs.edit().putString("session_id", value).apply() }

    var deviceToken: String?
        get() = prefs.getString("device_token", null)
        set(value) { prefs.edit().putString("device_token", value).apply() }

    fun clear() { prefs.edit().clear().apply() }
}
