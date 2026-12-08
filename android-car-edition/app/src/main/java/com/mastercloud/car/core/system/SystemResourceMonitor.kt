package com.mastercloud.car.core.system

import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.Environment
import android.os.StatFs
import java.io.File

data class SwapDeviceInfo(
    val devicePath: String,
    val type: String,
    val sizeBytes: Long,
    val usedBytes: Long,
    val priority: Int,
)

data class ThermalReading(
    val zoneName: String,
    val tempCelsius: Float,
)

data class SystemSnapshot(
    val totalRamBytes: Long,
    val availRamBytes: Long,
    val usedRamBytes: Long,
    val isLowRamState: Boolean,
    val isLowRamDeviceFlag: Boolean,
    val appHeapUsedBytes: Long,
    val appHeapMaxBytes: Long,
    val nativeHeapAllocatedBytes: Long,
    val memInfoBuffersBytes: Long,
    val memInfoCachedBytes: Long,
    val zramSupported: Boolean,
    val zramTotalBytes: Long,
    val zramUsedBytes: Long,
    val zramAlgorithm: String?,
    val zramSysfsRestricted: Boolean,
    val swapTotalBytes: Long,
    val swapFreeBytes: Long,
    val swapDevices: List<SwapDeviceInfo>,
    val internalStorageTotalBytes: Long,
    val internalStorageFreeBytes: Long,
    val cpuCores: Int,
    val cpuMaxFreqMhz: Int?,
    val cpuCurrentFreqMhz: Int?,
    val cpuArchitecture: String,
    val socOrHardware: String,
    val batterySupported: Boolean,
    val batteryPercent: Int?,
    val batteryTempC: Float?,
    val batteryVoltageMv: Int?,
    val thermalReadings: List<ThermalReading>,
    val thermalRestrictedReason: String?,
    val androidRelease: String,
    val sdkInt: Int,
    val screenWidthPx: Int,
    val screenHeightPx: Int,
)

class SystemResourceMonitor(private val context: Context) {
    private val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager

    fun captureSnapshot(): SystemSnapshot {
        val memInfo = ActivityManager.MemoryInfo()
        activityManager?.getMemoryInfo(memInfo)

        val procMem = parseProcMemInfo()
        val totalRam = if (memInfo.totalMem > 0) memInfo.totalMem else (procMem["MemTotal"] ?: 0L)
        val availRam = if (memInfo.availMem > 0) memInfo.availMem else (procMem["MemAvailable"] ?: 0L)
        val usedRam = (totalRam - availRam).coerceAtLeast(0L)

        val runtime = Runtime.getRuntime()
        val appHeapUsed = (runtime.totalMemory() - runtime.freeMemory()).coerceAtLeast(0L)
        val appHeapMax = runtime.maxMemory()
        val nativeHeap = Debug.getNativeHeapAllocatedSize().coerceAtLeast(0L)

        val swaps = parseProcSwaps()
        val zramEntry = swaps.firstOrNull { it.devicePath.contains("zram", ignoreCase = true) }
        val zramSys = readZramSysfs()

        val swapTotalFromMem = procMem["SwapTotal"] ?: 0L
        val swapFreeFromMem = procMem["SwapFree"] ?: 0L
        val zramTotal = when {
            zramSys.diskSizeBytes > 0 -> zramSys.diskSizeBytes
            zramEntry != null -> zramEntry.sizeBytes
            swapTotalFromMem > 0 && swaps.isEmpty() -> swapTotalFromMem // Android commonly uses zram0 even if /proc/swaps is restricted
            else -> 0L
        }
        val zramUsed = when {
            zramSys.origDataBytes > 0 -> zramSys.origDataBytes
            zramEntry != null -> zramEntry.usedBytes
            swapTotalFromMem > 0 -> (swapTotalFromMem - swapFreeFromMem).coerceAtLeast(0L)
            else -> 0L
        }

        val dataDir = Environment.getDataDirectory()
        val statFs = StatFs(dataDir.path)
        val internalTotal = statFs.totalBytes
        val internalFree = statFs.availableBytes

        val cpuInfo = readCpuSummary()
        val battery = readBatteryInfo()
        val thermals = readThermalZones()
        val metrics = context.resources.displayMetrics

        return SystemSnapshot(
            totalRamBytes = totalRam,
            availRamBytes = availRam,
            usedRamBytes = usedRam,
            isLowRamState = memInfo.lowMemory,
            isLowRamDeviceFlag = activityManager?.isLowRamDevice == true,
            appHeapUsedBytes = appHeapUsed,
            appHeapMaxBytes = appHeapMax,
            nativeHeapAllocatedBytes = nativeHeap,
            memInfoBuffersBytes = procMem["Buffers"] ?: 0L,
            memInfoCachedBytes = procMem["Cached"] ?: 0L,
            zramSupported = zramTotal > 0 || zramEntry != null || zramSys.diskSizeBytes > 0,
            zramTotalBytes = zramTotal,
            zramUsedBytes = zramUsed,
            zramAlgorithm = zramSys.compAlgorithm,
            zramSysfsRestricted = zramSys.restricted,
            swapTotalBytes = swapTotalFromMem,
            swapFreeBytes = swapFreeFromMem,
            swapDevices = swaps,
            internalStorageTotalBytes = internalTotal,
            internalStorageFreeBytes = internalFree,
            cpuCores = Runtime.getRuntime().availableProcessors(),
            cpuMaxFreqMhz = cpuInfo.maxFreqMhz,
            cpuCurrentFreqMhz = cpuInfo.curFreqMhz,
            cpuArchitecture = Build.SUPPORTED_ABIS.firstOrNull() ?: System.getProperty("os.arch") ?: "arm",
            socOrHardware = cpuInfo.hardwareName ?: "${Build.MANUFACTURER} ${Build.MODEL}",
            batterySupported = battery.supported,
            batteryPercent = battery.percent,
            batteryTempC = battery.tempC,
            batteryVoltageMv = battery.voltageMv,
            thermalReadings = thermals.first,
            thermalRestrictedReason = thermals.second,
            androidRelease = Build.VERSION.RELEASE ?: "15",
            sdkInt = Build.VERSION.SDK_INT,
            screenWidthPx = metrics.widthPixels,
            screenHeightPx = metrics.heightPixels,
        )
    }

    internal fun parseProcMemInfo(): Map<String, Long> {
        val map = mutableMapOf<String, Long>()
        try {
            val file = File("/proc/meminfo")
            if (!file.canRead()) return map
            file.useLines { lines ->
                lines.forEach { line ->
                    val colonIdx = line.indexOf(':')
                    if (colonIdx > 0) {
                        val key = line.substring(0, colonIdx).trim()
                        val rest = line.substring(colonIdx + 1).trim()
                        val num = rest.split(Regex("\\s+")).firstOrNull()?.toLongOrNull()
                        if (num != null) {
                            map[key] = num * 1024L
                        }
                    }
                }
            }
        } catch (_: Throwable) {
        }
        return map
    }

    internal fun parseProcSwaps(): List<SwapDeviceInfo> {
        val list = mutableListOf<SwapDeviceInfo>()
        try {
            val file = File("/proc/swaps")
            if (!file.canRead()) return list
            file.readLines().drop(1).forEach { line ->
                val parts = line.trim().split(Regex("\\s+"))
                if (parts.size >= 5) {
                    val sizeKb = parts[2].toLongOrNull() ?: 0L
                    val usedKb = parts[3].toLongOrNull() ?: 0L
                    val prio = parts[4].toIntOrNull() ?: 0
                    list.add(
                        SwapDeviceInfo(
                            devicePath = parts[0],
                            type = parts[1],
                            sizeBytes = sizeKb * 1024L,
                            usedBytes = usedKb * 1024L,
                            priority = prio
                        )
                    )
                }
            }
        } catch (_: Throwable) {
        }
        return list
    }

    private data class ZramSysfs(
        val diskSizeBytes: Long,
        val origDataBytes: Long,
        val compAlgorithm: String?,
        val restricted: Boolean,
    )

    private fun readZramSysfs(): ZramSysfs {
        val dir = File("/sys/block/zram0")
        if (!dir.exists()) {
            return ZramSysfs(0L, 0L, null, restricted = false)
        }
        return try {
            val diskSizeFile = File(dir, "disksize")
            if (!diskSizeFile.canRead()) {
                return ZramSysfs(0L, 0L, null, restricted = true)
            }
            val diskSize = diskSizeFile.readText().trim().toLongOrNull() ?: 0L
            val mmStatFile = File(dir, "mm_stat")
            var origBytes = 0L
            if (mmStatFile.canRead()) {
                val firstToken = mmStatFile.readText().trim().split(Regex("\\s+")).firstOrNull()?.toLongOrNull()
                if (firstToken != null) origBytes = firstToken
            }
            val algFile = File(dir, "comp_algorithm")
            val alg = if (algFile.canRead()) {
                algFile.readText().trim().let { text ->
                    Regex("\\[([^\\]]+)\\]").find(text)?.groupValues?.getOrNull(1) ?: text
                }
            } else null
            ZramSysfs(diskSize, origBytes, alg, restricted = false)
        } catch (_: Throwable) {
            ZramSysfs(0L, 0L, null, restricted = true)
        }
    }

    private data class CpuSummary(val hardwareName: String?, val curFreqMhz: Int?, val maxFreqMhz: Int?)

    private fun readCpuSummary(): CpuSummary {
        var hw: String? = null
        try {
            val cpuInfo = File("/proc/cpuinfo")
            if (cpuInfo.canRead()) {
                cpuInfo.useLines { lines ->
                    for (line in lines) {
                        if (line.startsWith("Hardware", ignoreCase = true) || line.startsWith("model name", ignoreCase = true)) {
                            hw = line.substringAfter(':').trim()
                            break
                        }
                    }
                }
            }
        } catch (_: Throwable) {
        }
        val curKhz = readSysInt("/sys/devices/system/cpu/cpu0/cpufreq/scaling_cur_freq")
        val maxKhz = readSysInt("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq")
        return CpuSummary(
            hardwareName = hw,
            curFreqMhz = curKhz?.div(1000),
            maxFreqMhz = maxKhz?.div(1000)
        )
    }

    private fun readSysInt(path: String): Int? = try {
        val f = File(path)
        if (f.canRead()) f.readText().trim().toIntOrNull() else null
    } catch (_: Throwable) {
        null
    }

    private data class BatteryInfo(val supported: Boolean, val percent: Int?, val tempC: Float?, val voltageMv: Int?)

    private fun readBatteryInfo(): BatteryInfo {
        return try {
            val intent = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
            if (intent == null) {
                BatteryInfo(false, null, null, null)
            } else {
                val present = intent.getBooleanExtra(BatteryManager.EXTRA_PRESENT, true)
                val level = intent.getIntExtra(BatteryManager.EXTRA_LEVEL, -1)
                val scale = intent.getIntExtra(BatteryManager.EXTRA_SCALE, -1)
                val tempTenths = intent.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, -1)
                val voltage = intent.getIntExtra(BatteryManager.EXTRA_VOLTAGE, -1)
                val pct = if (level >= 0 && scale > 0) ((level * 100f) / scale).toInt() else null
                val temp = if (tempTenths > 0) tempTenths / 10f else null
                val volt = if (voltage > 0) voltage else null
                // Many car head units report battery unavailable or fake 0%/absent
                val supported = present && (pct != null || temp != null)
                BatteryInfo(supported, pct, temp, volt)
            }
        } catch (_: Throwable) {
            BatteryInfo(false, null, null, null)
        }
    }

    private fun readThermalZones(): Pair<List<ThermalReading>, String?> {
        val readings = mutableListOf<ThermalReading>()
        return try {
            val base = File("/sys/class/thermal")
            if (!base.exists()) return readings to "No /sys/class/thermal interface on device"
            val zones = base.listFiles { f -> f.name.startsWith("thermal_zone") }
            if (zones == null) {
                return readings to "Thermal sysfs restricted by Android 15 SELinux policy"
            }
            for (zone in zones.take(8)) {
                val tempFile = File(zone, "temp")
                val typeFile = File(zone, "type")
                if (tempFile.canRead()) {
                    val raw = tempFile.readText().trim().toFloatOrNull() ?: continue
                    val celsius = if (raw > 200f) raw / 1000f else raw
                    if (celsius in -20f..130f) {
                        val name = if (typeFile.canRead()) typeFile.readText().trim() else zone.name
                        readings.add(ThermalReading(name, celsius))
                    }
                }
            }
            if (readings.isEmpty()) {
                readings to "Thermal zones unreadable without privileged SELinux context"
            } else {
                readings to null
            }
        } catch (_: Throwable) {
            readings to "Thermal sysfs inaccessible"
        }
    }
}
