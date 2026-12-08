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
