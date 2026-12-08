package com.mastercloud.car.core.config

import android.app.ActivityManager
import android.content.Context
import android.content.SharedPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONObject
import com.mastercloud.car.BuildConfig

data class AppSettings(
    val lowRamMode: Boolean = true,
    val offlineMode: Boolean = false,
    val lowDataMode: Boolean = false,
    val gatewayUrl: String = BuildConfig.DEFAULT_GATEWAY_URL,
    val ai15bEndpointUrl: String = "",
    val ai15bModelId: String = "",
    val supabaseUrl: String = BuildConfig.SUPABASE_URL,
    val supabaseAnonKey: String = BuildConfig.SUPABASE_ANON_KEY,
    val usbTreeUri: String = "",
    val usbCacheTargetBytes: Long = 5L * 1024L * 1024L * 1024L, // 5 GB default target on 32 GB USB
    val allowKernelSwapProbe: Boolean = false,
    val ttsEnabled: Boolean = true,
    val playerMaxHeightPx: Int = 600, // Tuned for 1024x600 head unit
    val playerPreferHardware: Boolean = true,
    val playEqPreset: Int = 0,
    val autoRecoverTransfers: Boolean = true,
)

class AppSettingsStore(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val backupPrefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(BACKUP_PREFS_NAME, Context.MODE_PRIVATE)

    private val defaultLowRam: Boolean = detectLowRamDevice(context)

    private val _settings = MutableStateFlow(loadInternal())
    val settings: StateFlow<AppSettings> = _settings.asStateFlow()

    val current: AppSettings
        get() = _settings.value

    private fun detectLowRamDevice(context: Context): Boolean {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager ?: return true
        val memInfo = ActivityManager.MemoryInfo()
        am.getMemoryInfo(memInfo)
        // Enable Low-RAM operating mode automatically if device has <= 2.5 GB physical RAM
        return am.isLowRamDevice || memInfo.totalMem <= 2_684_354_560L
    }

    @Synchronized
    private fun loadInternal(): AppSettings {
        val source = if (prefs.contains(KEY_CONFIG_JSON)) prefs else backupPrefs
        val raw = source.getString(KEY_CONFIG_JSON, null)
        if (!raw.isNullOrBlank()) {
            try {
                return fromJson(JSONObject(raw))
            } catch (_: Exception) {
                // Fall back to backup if primary JSON was interrupted mid-write
                val backupRaw = backupPrefs.getString(KEY_CONFIG_JSON, null)
                if (!backupRaw.isNullOrBlank()) {
                    try {
                        return fromJson(JSONObject(backupRaw))
                    } catch (_: Exception) {
                    }
                }
            }
        }
        return AppSettings(lowRamMode = defaultLowRam)
    }

    @Synchronized
    fun update(transform: (AppSettings) -> AppSettings): AppSettings {
        val next = transform(_settings.value)
        val json = toJson(next).toString()
        // Transaction-safe two-phase write: primary commit, then backup commit
        val primaryOk = prefs.edit().putString(KEY_CONFIG_JSON, json).commit()
        if (primaryOk) {
            backupPrefs.edit().putString(KEY_CONFIG_JSON, json).apply()
        }
        _settings.value = next
        return next
    }

    fun exportPublicBackupJson(): String {
        // Exports configuration safely without any authentication secrets or tokens
        return toJson(_settings.value).apply {
            put("schemaVersion", 1)
            put("app", "MASTER CLOUD - CAR EDITION")
        }.toString(2)
    }

    fun importPublicBackupJson(jsonText: String): Boolean {
        return try {
            val obj = JSONObject(jsonText)
            val parsed = fromJson(obj)
            update { parsed }
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun toJson(s: AppSettings): JSONObject = JSONObject().apply {
        put("lowRamMode", s.lowRamMode)
        put("offlineMode", s.offlineMode)
        put("lowDataMode", s.lowDataMode)
        put("gatewayUrl", s.gatewayUrl)
        put("ai15bEndpointUrl", s.ai15bEndpointUrl)
        put("ai15bModelId", s.ai15bModelId)
        put("supabaseUrl", s.supabaseUrl)
        put("supabaseAnonKey", s.supabaseAnonKey)
        put("usbTreeUri", s.usbTreeUri)
        put("usbCacheTargetBytes", s.usbCacheTargetBytes)
        put("allowKernelSwapProbe", s.allowKernelSwapProbe)
        put("ttsEnabled", s.ttsEnabled)
        put("playerMaxHeightPx", s.playerMaxHeightPx)
        put("playerPreferHardware", s.playerPreferHardware)
        put("playEqPreset", s.playEqPreset)
        put("autoRecoverTransfers", s.autoRecoverTransfers)
    }

    private fun fromJson(obj: JSONObject): AppSettings {
        val rawSupabaseUrl = obj.optString("supabaseUrl", BuildConfig.SUPABASE_URL)
        val rawSupabaseKey = obj.optString("supabaseAnonKey", BuildConfig.SUPABASE_ANON_KEY)
        return AppSettings(
            lowRamMode = obj.optBoolean("lowRamMode", defaultLowRam),
            offlineMode = obj.optBoolean("offlineMode", false),
            lowDataMode = obj.optBoolean("lowDataMode", false),
            gatewayUrl = obj.optString("gatewayUrl", BuildConfig.DEFAULT_GATEWAY_URL).trim().trimEnd('/'),
            ai15bEndpointUrl = obj.optString("ai15bEndpointUrl", "").trim().trimEnd('/'),
            ai15bModelId = obj.optString("ai15bModelId", "").trim(),
            supabaseUrl = if (rawSupabaseUrl.isNotBlank()) rawSupabaseUrl else BuildConfig.SUPABASE_URL,
            supabaseAnonKey = if (rawSupabaseKey.isNotBlank()) rawSupabaseKey else BuildConfig.SUPABASE_ANON_KEY,
            usbTreeUri = obj.optString("usbTreeUri", ""),
            usbCacheTargetBytes = obj.optLong("usbCacheTargetBytes", 5L * 1024L * 1024L * 1024L)
                .coerceIn(256L * 1024L * 1024L, 16L * 1024L * 1024L * 1024L),
            allowKernelSwapProbe = obj.optBoolean("allowKernelSwapProbe", false),
            ttsEnabled = obj.optBoolean("ttsEnabled", true),
            playerMaxHeightPx = obj.optInt("playerMaxHeightPx", 600).coerceIn(360, 2160),
            playerPreferHardware = obj.optBoolean("playerPreferHardware", true),
            playEqPreset = obj.optInt("playEqPreset", 0),
            autoRecoverTransfers = obj.optBoolean("autoRecoverTransfers", true),
        )
    }

    companion object {
        private const val PREFS_NAME = "mc_car_settings_primary"
        private const val BACKUP_PREFS_NAME = "mc_car_settings_backup"
        private const val KEY_CONFIG_JSON = "config_json"
    }
}
