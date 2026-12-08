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
