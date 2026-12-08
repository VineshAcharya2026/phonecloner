package com.cyberguard.auditor.network

import com.cyberguard.auditor.BuildConfig
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONObject
import java.util.concurrent.TimeUnit

class ApiClient(
    private val baseUrl: String = BuildConfig.API_BASE_URL,
) {
    private val client = OkHttpClient.Builder()
        .connectTimeout(30, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .build()

    private val json = "application/json; charset=utf-8".toMediaType()

    fun pair(pairingCode: String, basics: JSONObject): JSONObject {
        val body = JSONObject()
        body.put("pairingCode", pairingCode)
        body.put("deviceName", basics.optString("deviceName"))
        body.put("model", basics.optString("model"))
        body.put("manufacturer", basics.optString("manufacturer"))
        body.put("osVersion", basics.optString("osVersion"))
        body.put("securityPatch", basics.optString("securityPatch"))
        body.put("androidIdHash", basics.optString("androidIdHash"))
        return post("/devices/pair", body)
    }

    fun submitAssessment(
        deviceToken: String,
        deviceId: String,
        userId: String,
        telemetry: JSONObject,
    ): JSONObject {
        val body = JSONObject()
        body.put("deviceId", deviceId)
        body.put("userId", userId)
        body.put("telemetry", telemetry)
        return post("/devices/assessments", body, bearer = deviceToken)
    }

    private fun post(path: String, body: JSONObject, bearer: String? = null): JSONObject {
        val builder = Request.Builder()
            .url(baseUrl.trimEnd('/') + path)
            .post(body.toString().toRequestBody(json))
        if (bearer != null) {
            builder.header("Authorization", "Bearer $bearer")
        }
        client.newCall(builder.build()).execute().use { response ->
            val text = response.body?.string().orEmpty()
            if (!response.isSuccessful) {
                throw IllegalStateException("API ${response.code}: $text")
            }
            return JSONObject(text)
        }
    }
}
