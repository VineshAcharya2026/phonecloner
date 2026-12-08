package com.cyberguard.auditor.security

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.admin.DevicePolicyManager
import android.content.Context
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.Build
import android.provider.Settings
import android.view.accessibility.AccessibilityManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.security.MessageDigest
import java.time.Instant

/**
 * Collects device security facts using official Android APIs only.
 * Requires the user to install this companion and grant QUERY_ALL_PACKAGES.
 * Does not bypass permissions, hide itself, or exfiltrate credentials.
 */
class DeviceAuditor(private val context: Context) {

    fun collectTelemetry(): JSONObject {
        val pm = context.packageManager
        val apps = JSONArray()
        val installed = pm.getInstalledApplications(PackageManager.GET_META_DATA)
        val accessibilityPkgs = accessibilityPackages()
        val adminPkgs = deviceAdminPackages()

        for (app in installed) {
            val packageInfo = try {
                if (Build.VERSION.SDK_INT >= 33) {
                    pm.getPackageInfo(
                        app.packageName,
                        PackageManager.PackageInfoFlags.of(PackageManager.GET_PERMISSIONS.toLong()),
                    )
                } else {
                    @Suppress("DEPRECATION")
                    pm.getPackageInfo(app.packageName, PackageManager.GET_PERMISSIONS)
                }
            } catch (_: Exception) {
                null
            }

            val requested = packageInfo?.requestedPermissions?.toList() ?: emptyList()
            val granted = requested.filter { perm ->
                pm.checkPermission(perm, app.packageName) == PackageManager.PERMISSION_GRANTED
            }

            val installSource = try {
                if (Build.VERSION.SDK_INT >= 30) {
                    pm.getInstallSourceInfo(app.packageName).installingPackageName
                } else {
                    @Suppress("DEPRECATION")
                    pm.getInstallerPackageName(app.packageName)
                }
            } catch (_: Exception) {
                null
            }

            val obj = JSONObject()
            obj.put("packageName", app.packageName)
            obj.put("appName", app.loadLabel(pm).toString())
            obj.put("versionName", packageInfo?.versionName ?: JSONObject.NULL)
            obj.put("isSystemApp", (app.flags and ApplicationInfo.FLAG_SYSTEM) != 0)
            obj.put("requestedPermissions", JSONArray(requested))
            obj.put("grantedPermissions", JSONArray(granted))
            obj.put("installSource", installSource ?: JSONObject.NULL)
            obj.put("hasAccessibility", accessibilityPkgs.contains(app.packageName))
            obj.put("isDeviceAdmin", adminPkgs.contains(app.packageName))
            apps.put(obj)
        }

        val network = JSONObject()
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val active = cm.activeNetwork
        val caps = active?.let { cm.getNetworkCapabilities(it) }
        network.put("wifiConnected", caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true)
        network.put("vpnActive", caps?.hasTransport(NetworkCapabilities.TRANSPORT_VPN) == true)
        network.put("usesPrivateDns", privateDnsEnabled())
        network.put("captivePortalSuspected", caps?.hasCapability(NetworkCapabilities.NET_CAPABILITY_CAPTIVE_PORTAL) == true)

        val root = JSONObject()
        root.put("deviceName", Settings.Global.getString(context.contentResolver, Settings.Global.DEVICE_NAME)
            ?: Build.MODEL)
        root.put("model", Build.MODEL)
        root.put("manufacturer", Build.MANUFACTURER)
        root.put("osVersion", Build.VERSION.RELEASE)
        root.put("apiLevel", Build.VERSION.SDK_INT)
        root.put("securityPatch", Build.VERSION.SECURITY_PATCH)
        root.put("androidIdHash", sha256(Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID) ?: ""))
        root.put("isRooted", detectRootIndicators())
        root.put("developerOptionsEnabled", Settings.Global.getInt(context.contentResolver, Settings.Global.DEVELOPMENT_SETTINGS_ENABLED, 0) == 1)
        root.put("adbEnabled", Settings.Global.getInt(context.contentResolver, Settings.Global.ADB_ENABLED, 0) == 1)
        root.put("unknownSourcesEnabled", unknownSourcesEnabled())
        root.put("encryptionStatus", encryptionStatus())
        root.put("screenLockEnabled", isDeviceSecure())
        root.put("network", network)
        root.put("apps", apps)
        root.put("collectedAt", Instant.now().toString())
        root.put("collectorVersion", "1.0.0")
        return root
    }

    private fun accessibilityPackages(): Set<String> {
        val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as AccessibilityManager
        return am.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            .mapNotNull { it.resolveInfo?.serviceInfo?.packageName }
            .toSet()
    }

    private fun deviceAdminPackages(): Set<String> {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        return dpm.activeAdmins?.map { it.packageName }?.toSet() ?: emptySet()
    }

    private fun privateDnsEnabled(): Boolean {
        return try {
            val mode = Settings.Global.getString(context.contentResolver, "private_dns_mode")
            mode == "hostname" || mode == "opportunistic"
        } catch (_: Exception) {
            false
        }
    }

    private fun unknownSourcesEnabled(): Boolean {
        return try {
            @Suppress("DEPRECATION")
            Settings.Secure.getInt(context.contentResolver, Settings.Secure.INSTALL_NON_MARKET_APPS, 0) == 1
        } catch (_: Exception) {
            false
        }
    }

    private fun encryptionStatus(): String {
        val dpm = context.getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager
        return when (dpm.storageEncryptionStatus) {
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE,
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_DEFAULT_KEY,
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVE_PER_USER -> "encrypted"
            DevicePolicyManager.ENCRYPTION_STATUS_INACTIVE,
            DevicePolicyManager.ENCRYPTION_STATUS_ACTIVATING -> "unencrypted"
            else -> "unknown"
        }
    }

    private fun isDeviceSecure(): Boolean {
        val km = context.getSystemService(Context.KEYGUARD_SERVICE) as android.app.KeyguardManager
        return km.isDeviceSecure
    }

    /** Heuristic indicators only — not a bypass or root exploit. */
    private fun detectRootIndicators(): Boolean {
        val paths = listOf(
            "/system/app/Superuser.apk",
            "/sbin/su",
            "/system/bin/su",
            "/system/xbin/su",
            "/data/local/xbin/su",
            "/data/local/bin/su",
            "/system/sd/xbin/su",
            "/system/bin/failsafe/su",
            "/data/local/su",
        )
        if (paths.any { File(it).exists() }) return true
        if (Build.TAGS?.contains("test-keys") == true) return true
        return false
    }

    private fun sha256(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }
    }
}
