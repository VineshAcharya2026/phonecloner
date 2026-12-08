#!/usr/bin/env python3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def w(rel: str, content: str) -> None:
    path = ROOT / rel
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content.lstrip("\n"), encoding="utf-8")
    print("wrote", rel)


w(
    "android/app/build.gradle.kts",
    r'''
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.phonecloner.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.phonecloner.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"
        buildConfigField("String", "API_BASE_URL", "\"http://10.0.2.2:4000/api/v1\"")
    }

    buildFeatures {
        viewBinding = true
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.2.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
''',
)

w(
    "android/app/src/main/AndroidManifest.xml",
    r'''
<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.READ_CONTACTS" />
    <uses-permission android:name="android.permission.WRITE_CONTACTS" />
    <uses-permission android:name="android.permission.READ_MEDIA_IMAGES" />
    <uses-permission android:name="android.permission.READ_MEDIA_VIDEO" />
    <uses-permission android:name="android.permission.READ_MEDIA_AUDIO" />
    <uses-permission android:name="android.permission.READ_EXTERNAL_STORAGE" android:maxSdkVersion="32" />
    <!-- SMS / call log are optional and must be declared only if distributing outside Play or as default SMS role app -->
    <uses-permission android:name="android.permission.READ_SMS" />
    <uses-permission android:name="android.permission.READ_CALL_LOG" />

    <application
        android:allowBackup="false"
        android:icon="@android:drawable/ic_menu_upload"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
        android:supportsRtl="true"
        android:theme="@style/Theme.PhoneCloner"
        android:usesCleartextTraffic="true">
        <activity
            android:name=".ui.MainActivity"
            android:exported="true"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
''',
)

w(
    "android/app/src/main/res/values/strings.xml",
    r'''
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">Phone Cloner</string>
    <string name="consent">This app migrates data only after you enter a pairing code from your Phone Cloner account. Permissions are requested one-by-one. No hidden access.</string>
    <string name="pairing_hint">Source pairing code</string>
    <string name="pair_action">Pair as source phone</string>
    <string name="export_contacts">Export contacts (VCF)</string>
    <string name="clear_local">Clear local pairing</string>
</resources>
''',
)

w(
    "android/app/src/main/res/values/themes.xml",
    r'''
<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.PhoneCloner" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">#2F6BFF</item>
        <item name="colorPrimaryVariant">#1E4FD6</item>
        <item name="colorOnPrimary">#FFFFFF</item>
        <item name="android:statusBarColor">#0B1F3A</item>
    </style>
</resources>
''',
)

w(
    "android/app/src/main/java/com/phonecloner/app/auth/SecureStore.kt",
    r'''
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
''',
)

w(
    "android/app/src/main/java/com/phonecloner/app/network/ApiClient.kt",
    r'''
package com.phonecloner.app.network

import com.phonecloner.app.BuildConfig
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ApiClient(private val baseUrl: String = BuildConfig.API_BASE_URL) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()
    private val json = "application/json; charset=utf-8".toMediaType()

    fun registerDevice(token: String, deviceName: String, role: String = "source"): JSONObject {
        val body = JSONObject()
            .put("token", token)
            .put("deviceName", deviceName)
            .put("preferredRole", role)
            .put("manufacturer", android.os.Build.MANUFACTURER)
            .put("model", android.os.Build.MODEL)
            .put("osVersion", android.os.Build.VERSION.RELEASE)
            .put("appVersion", "1.0.0")
        return post("/devices/register", body)
    }

    fun updatePermissions(sessionId: String, deviceToken: String, permissions: JSONObject): JSONObject {
        val body = JSONObject().put("permissions", permissions)
        return post("/migrations/$sessionId/permissions", body, deviceToken)
    }

    fun postProgress(sessionId: String, deviceToken: String, progress: JSONObject, item: JSONObject?): JSONObject {
        val body = JSONObject().put("progress", progress)
        if (item != null) body.put("item", item)
        return post("/migrations/$sessionId/progress", body, deviceToken)
    }

    private fun post(path: String, body: JSONObject, bearer: String? = null): JSONObject {
        val builder = Request.Builder()
            .url(baseUrl.trimEnd('/') + path)
            .post(body.toString().toRequestBody(json))
        if (bearer != null) builder.header("Authorization", "Bearer $bearer")
        client.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) throw IllegalStateException("API ${response.code}: $text")
            return JSONObject(text)
        }
    }
}
''',
)

w(
    "android/app/src/main/java/com/phonecloner/app/migration/ContactsExporter.kt",
    r'''
package com.phonecloner.app.migration

import android.content.Context
import android.provider.ContactsContract
import java.io.File

/** Exports contacts the user authorized via READ_CONTACTS into a VCF file. */
class ContactsExporter(private val context: Context) {
    fun exportToVcf(): File {
        val out = File(context.cacheDir, "phonecloner-contacts.vcf")
        out.bufferedWriter().use { writer ->
            val cursor = context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                ),
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC",
            ) ?: return out

            cursor.use {
                val nameIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numberIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (it.moveToNext()) {
                    val name = it.getString(nameIdx) ?: continue
                    val number = it.getString(numberIdx) ?: continue
                    writer.appendLine("BEGIN:VCARD")
                    writer.appendLine("VERSION:3.0")
                    writer.appendLine("FN:${escape(name)}")
                    writer.appendLine("TEL;TYPE=CELL:${escape(number)}")
                    writer.appendLine("END:VCARD")
                }
            }
        }
        return out
    }

    private fun escape(value: String): String = value.replace("\n", "\\n").replace(",", "\\,")
}
''',
)

w(
    "android/app/src/main/java/com/phonecloner/app/ui/MainActivity.kt",
    r'''
package com.phonecloner.app.ui

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.phonecloner.app.R
import com.phonecloner.app.auth.SecureStore
import com.phonecloner.app.migration.ContactsExporter
import com.phonecloner.app.network.ApiClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

class MainActivity : AppCompatActivity() {
    private lateinit var store: SecureStore
    private lateinit var status: TextView
    private val api = ApiClient()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)
        store = SecureStore(this)
        status = findViewById(R.id.statusText)
        val codeInput = findViewById<EditText>(R.id.pairingCodeInput)

        findViewById<Button>(R.id.pairButton).setOnClickListener {
            runJob("Pairing…") {
                val result = api.registerDevice(codeInput.text.toString().trim(), android.os.Build.MODEL, "source")
                store.deviceId = result.getString("deviceId")
                store.sessionId = result.getString("sessionId")
                store.deviceToken = result.getString("deviceToken")
                "Paired as source.\nSession: ${store.sessionId}"
            }
        }

        findViewById<Button>(R.id.exportContactsButton).setOnClickListener {
            ensureContactsPermission()
            runJob("Exporting contacts…") {
                val token = store.deviceToken ?: error("Pair first")
                val sessionId = store.sessionId ?: error("Missing session")
                val perms = JSONObject().put("contacts", "granted")
                api.updatePermissions(sessionId, token, perms)
                val file = ContactsExporter(this@MainActivity).exportToVcf()
                val progress = JSONObject()
                    .put("percent", 100)
                    .put("bytesTransferred", file.length())
                    .put("bytesTotal", file.length())
                    .put("filesCompleted", 1)
                    .put("filesTotal", 1)
                    .put("filesFailed", 0)
                    .put("speedBps", file.length())
                val item = JSONObject()
                    .put("itemKey", "contacts.vcf")
                    .put("category", "contacts")
                    .put("displayName", file.name)
                    .put("status", "completed")
                    .put("sizeBytes", file.length())
                    .put("mimeType", "text/vcard")
                api.postProgress(sessionId, token, progress, item)
                "Exported ${file.name} (${file.length()} bytes). Upload/transfer via dashboard WebRTC path."
            }
        }

        findViewById<Button>(R.id.clearButton).setOnClickListener {
            store.clear()
            status.text = "Local pairing cleared."
        }

        status.text = store.deviceToken?.let { "Paired device ${store.deviceId}" }
            ?: "Enter the source pairing code from the Phone Cloner website."
    }

    private fun ensureContactsPermission() {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_CONTACTS) != PackageManager.PERMISSION_GRANTED) {
            ActivityCompat.requestPermissions(this, arrayOf(Manifest.permission.READ_CONTACTS), 1001)
        }
    }

    private fun runJob(pending: String, block: suspend () -> String) {
        status.text = pending
        lifecycleScope.launch {
            status.text = try {
                withContext(Dispatchers.IO) { block() }
            } catch (e: Exception) {
                "Error: ${e.message}"
            }
        }
    }
}
''',
)

w(
    "android/app/src/main/res/layout/activity_main.xml",
    r'''
<?xml version="1.0" encoding="utf-8"?>
<ScrollView xmlns:android="http://schemas.android.com/apk/res/android"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#FFFFFF"
    android:padding="24dp">
    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:orientation="vertical">
        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:text="@string/app_name"
            android:textColor="#0B1F3A"
            android:textSize="28sp"
            android:textStyle="bold" />
        <TextView
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:text="@string/consent"
            android:textColor="#44566C"
            android:textSize="14sp" />
        <EditText
            android:id="@+id/pairingCodeInput"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="24dp"
            android:hint="@string/pairing_hint"
            android:inputType="number"
            android:maxLength="6" />
        <Button
            android:id="@+id/pairButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="12dp"
            android:text="@string/pair_action" />
        <Button
            android:id="@+id/exportContactsButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:text="@string/export_contacts" />
        <Button
            android:id="@+id/clearButton"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:text="@string/clear_local" />
        <TextView
            android:id="@+id/statusText"
            android:layout_width="match_parent"
            android:layout_height="wrap_content"
            android:layout_marginTop="24dp"
            android:textColor="#0B1F3A"
            android:textSize="14sp" />
    </LinearLayout>
</ScrollView>
''',
)

w(
    "android/README.md",
    r'''
# Phone Cloner Android companion

Authorized migration companion for devices you own.

## Flow
1. Create a migration on the website and generate a **source pairing code**.
2. Enter the code in this app (pairs as source).
3. Grant contacts (and media) permissions when prompted — never silent.
4. Export contacts to VCF and report progress to the API.
5. Destination joins via QR/join link; WebRTC signaling is relayed by `/ws`.

SMS and call history remain companion-only and are subject to Android / Play policy restrictions.
''',
)

w(
    "android/settings.gradle.kts",
    r'''
pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "PhoneCloner"
include(":app")
''',
)

print("android rewritten")
