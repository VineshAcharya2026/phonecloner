package com.cyberguard.auditor.ui

import android.os.Bundle
import android.widget.Button
import android.widget.EditText
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.cyberguard.auditor.R
import com.cyberguard.auditor.auth.SecureStore
import com.cyberguard.auditor.network.ApiClient
import com.cyberguard.auditor.security.DeviceAuditor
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
                val auditor = DeviceAuditor(this@MainActivity)
                val telemetry = auditor.collectTelemetry()
                val basics = JSONObject()
                basics.put("deviceName", telemetry.getString("deviceName"))
                basics.put("model", telemetry.optString("model"))
                basics.put("manufacturer", telemetry.optString("manufacturer"))
                basics.put("osVersion", telemetry.optString("osVersion"))
                basics.put("securityPatch", telemetry.optString("securityPatch"))
                basics.put("androidIdHash", telemetry.optString("androidIdHash"))
                val result = api.pair(codeInput.text.toString().trim(), basics)
                store.deviceId = result.getString("deviceId")
                store.userId = result.getString("userId")
                store.deviceToken = result.getString("deviceToken")
                "Device authorized.\nID: ${store.deviceId}"
            }
        }

        findViewById<Button>(R.id.scanButton).setOnClickListener {
            runJob("Collecting inventory via official APIs…") {
                val token = store.deviceToken ?: error("Pair the device first")
                val deviceId = store.deviceId ?: error("Missing device id")
                val userId = store.userId ?: error("Missing user id")
                val telemetry = DeviceAuditor(this@MainActivity).collectTelemetry()
                val result = api.submitAssessment(token, deviceId, userId, telemetry)
                "Assessment complete.\nRisk: ${result.getInt("riskScore")}/100\nFindings: ${result.getJSONArray("findings").length()}"
            }
        }

        findViewById<Button>(R.id.revokeLocalButton).setOnClickListener {
            store.clear()
            status.text = "Local authorization cleared. Revoke also from the web dashboard."
        }

        status.text = if (store.deviceToken != null) {
            "Authorized device: ${store.deviceId}"
        } else {
            "Not paired. Generate a code in the CyberGuard dashboard, then enter it here."
        }
    }

    private fun runJob(pending: String, block: suspend () -> String) {
        status.text = pending
        lifecycleScope.launch {
            val message = try {
                withContext(Dispatchers.IO) { block() }
            } catch (e: Exception) {
                "Error: ${e.message}"
            }
            status.text = message
        }
    }
}
