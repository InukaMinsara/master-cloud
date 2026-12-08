package com.mastercloud.car.ui.dashboard

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import android.widget.Toast
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentDashboardBinding
import com.mastercloud.car.playback.PlaybackHub
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class DashboardFragment : Fragment() {

    private var _binding: FragmentDashboardBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentDashboardBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val act = activity as? MainActivity
        binding.cardPhysicalRam.setOnClickListener { act?.navigateTo(MainActivity.TAB_RAM) }
        binding.cardZram.setOnClickListener { act?.navigateTo(MainActivity.TAB_RAM) }
        binding.cardUsb.setOnClickListener { act?.navigateTo(MainActivity.TAB_RAM) }
        binding.cardCloudQuota.setOnClickListener {
            if (app.supabaseClient.session.value == null) {
                act?.openAccountLoginDialog(isStartupPrompt = false)
            } else {
                act?.navigateTo(MainActivity.TAB_DRIVE)
            }
        }
        binding.cardNetwork.setOnClickListener { act?.navigateTo(MainActivity.TAB_SETTINGS) }
        binding.cardGpu.setOnClickListener { act?.navigateTo(MainActivity.TAB_GPU) }
        binding.cardAi.setOnClickListener { act?.navigateTo(MainActivity.TAB_AI) }
        binding.cardMedia.setOnClickListener {
            val media = PlaybackHub.state.value
            if (media.activeVideoTitle != null && media.currentTrack == null) {
                act?.navigateTo(MainActivity.TAB_PLAYER)
            } else {
                act?.navigateTo(MainActivity.TAB_PLAY)
            }
        }
        binding.cardSensors.setOnClickListener { act?.navigateTo(MainActivity.TAB_SETTINGS) }

        binding.cardDashAccount.setOnClickListener {
            if (app.supabaseClient.session.value == null) {
                act?.openAccountLoginDialog(isStartupPrompt = false)
            } else {
                act?.navigateTo(MainActivity.TAB_DRIVE)
            }
        }
        binding.btnDashAccountAction.setOnClickListener {
            if (app.supabaseClient.session.value == null) {
                act?.openAccountLoginDialog(isStartupPrompt = false)
            } else {
                act?.navigateTo(MainActivity.TAB_DRIVE)
            }
        }

        fun runBoostNow() {
            binding.btnTurboBoost.isEnabled = false
            binding.btnTurboBoost.text = "Boosting..."
            viewLifecycleOwner.lifecycleScope.launch {
                val res = app.turboEngine.runTurboBoost()
                updateLocalTelemetry()
                if (_binding != null) {
                    binding.btnTurboBoost.isEnabled = true
                    binding.btnTurboBoost.text = "Turbo Boost"
                    Toast.makeText(
                        requireContext(),
                        "Turbo Boost Done: IO ${String.format("%.0f", res.cacheReadSpeedMbps)} MB/s · Cache Optimized",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }
        binding.btnTurboBoost.setOnClickListener { runBoostNow() }
        binding.cardTurboStatus.setOnClickListener { runBoostNow() }

        binding.btnToggleLowRam.setOnClickListener {
            val next = !app.settingsStore.current.lowRamMode
            app.settingsStore.update { it.copy(lowRamMode = next) }
            app.cacheManager.reconfigureForLowRam(next)
            refreshAll()
        }

        binding.btnToggleOffline.setOnClickListener {
            val next = !app.settingsStore.current.offlineMode
            app.settingsStore.update { it.copy(offlineMode = next) }
            app.networkMonitor.refresh()
            refreshAll()
        }

        binding.btnRefreshAll.setOnClickListener { refreshAll() }

        viewLifecycleOwner.lifecycleScope.launch {
            app.settingsStore.settings.collect { s ->
                binding.btnToggleLowRam.text = if (s.lowRamMode) "Low-RAM: ON" else "Low-RAM: OFF"
                binding.btnToggleOffline.text = if (s.offlineMode) "Offline: ON" else "Offline: OFF"
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.supabaseClient.session.collect { sess ->
                if (_binding == null) return@collect
                if (sess != null) {
                    binding.txtDashAuthTitle.text = "ACCOUNT CONNECTED · ${sess.displayName.uppercase()}"
                    binding.txtDashAuthSubtitle.text = "${sess.email} · Master Drive Vault Active"
                    binding.btnDashAccountAction.text = "Open Drive"
                } else {
                    binding.txtDashAuthTitle.text = "MASTER CLOUD ACCOUNT"
                    binding.txtDashAuthSubtitle.text = "Log in directly with Google or Email for 1 TB+ / 10 TB Vault"
                    binding.btnDashAccountAction.text = "Sign In / Google"
                }
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.turboEngine.telemetry.collect { t ->
                if (_binding != null) {
                    binding.txtDashTurboSummary.text = t.summaryLabel
                }
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            PlaybackHub.state.collect { media ->
                val trk = media.currentTrack
                if (trk != null) {
                    binding.txtMediaPrimary.text = trk.title
                    binding.txtMediaSecondary.text = "${trk.artist} · ${if (media.isPlaying) "Playing" else "Paused"} (${trk.sourceType})"
                } else if (media.activeVideoTitle != null) {
                    binding.txtMediaPrimary.text = media.activeVideoTitle
                    binding.txtMediaSecondary.text = if (media.activeVideoPlaying) "Video Playing" else "Video Paused"
                } else {
                    binding.txtMediaPrimary.text = "No Active Playback"
                    binding.txtMediaSecondary.text = "Tap to open Music or Video Player"
                }
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            while (isActive) {
                updateLocalTelemetry()
                delay(2500L)
            }
        }

        // 0ms instant populate from Turbo Snapshot Cache before network probes complete
        app.turboEngine.cachedQuota?.let { q ->
            binding.txtCloudPrimary.text = "${Formatters.formatBytes(q.usedStorageBytes)} / ${Formatters.formatBytes(q.totalQuotaBytes)}"
            binding.txtCloudSecondary.text = "${q.source} (${q.tier}) · Instant cache"
        }
        app.turboEngine.cachedGpuStatus?.takeIf { it.online }?.let { g ->
            val vramGb = String.format("%.1f GB", g.vramTotalMb / 1024.0)
            binding.txtGpuPrimary.text = "${g.gpuName} ($vramGb)"
            binding.txtGpuSecondary.text = "Util ${g.gpuUtilPct.toInt()}% · ${g.latencyMs}ms · ${g.statusNote}"
        }
        if (app.turboEngine.cachedAiModels.isNotEmpty()) {
            val models = app.turboEngine.cachedAiModels
            val primary = models.firstOrNull { it.is15bTarget } ?: models.first()
            binding.txtAiPrimary.text = "${primary.name} (${primary.parameterTier})"
            binding.txtAiSecondary.text = "${models.size} cloud model(s) ready · Zero local RAM load"
        }

        refreshCloudAndRemote()
    }

    private fun refreshAll() {
        viewLifecycleOwner.lifecycleScope.launch {
            updateLocalTelemetry()
        }
        // 0ms instant populate from Turbo Snapshot Cache before network probes complete
        app.turboEngine.cachedQuota?.let { q ->
            binding.txtCloudPrimary.text = "${Formatters.formatBytes(q.usedStorageBytes)} / ${Formatters.formatBytes(q.totalQuotaBytes)}"
            binding.txtCloudSecondary.text = "${q.source} (${q.tier}) · Instant cache"
        }
        app.turboEngine.cachedGpuStatus?.takeIf { it.online }?.let { g ->
            val vramGb = String.format("%.1f GB", g.vramTotalMb / 1024.0)
            binding.txtGpuPrimary.text = "${g.gpuName} ($vramGb)"
            binding.txtGpuSecondary.text = "Util ${g.gpuUtilPct.toInt()}% · ${g.latencyMs}ms · ${g.statusNote}"
        }
        if (app.turboEngine.cachedAiModels.isNotEmpty()) {
            val models = app.turboEngine.cachedAiModels
            val primary = models.firstOrNull { it.is15bTarget } ?: models.first()
            binding.txtAiPrimary.text = "${primary.name} (${primary.parameterTier})"
            binding.txtAiSecondary.text = "${models.size} cloud model(s) ready · Zero local RAM load"
        }

        refreshCloudAndRemote()
    }

    private suspend fun updateLocalTelemetry() {
        val snap = withContext(Dispatchers.IO) { app.resourceMonitor.captureSnapshot() }
        val usb = app.usbStorageManager.refresh("Dashboard check")
        val cache = withContext(Dispatchers.IO) { app.cacheManager.computeSnapshot() }
        if (_binding == null) return

        binding.txtDeviceSummary.text =
            "Android ${snap.androidRelease} · ${snap.cpuCores}x ${snap.cpuArchitecture} · ${snap.screenWidthPx}x${snap.screenHeightPx}"

        val ramPct = Formatters.percent(snap.usedRamBytes, snap.totalRamBytes)
        binding.meterRam.setProgress(
            ramPct,
            "$ramPct%",
            if (ramPct > 85) R.color.status_err else R.color.accent_cyan
        )
        binding.txtRamPrimary.text = "${Formatters.formatBytes(snap.usedRamBytes)} / ${Formatters.formatBytes(snap.totalRamBytes)}"
        binding.txtRamSecondary.text =
            "Free: ${Formatters.formatBytes(snap.availRamBytes)} · Heap: ${Formatters.formatBytes(snap.appHeapUsedBytes)}"

        if (snap.zramSupported) {
            val zPct = Formatters.percent(snap.zramUsedBytes, snap.zramTotalBytes)
            binding.meterZram.setProgress(zPct, "$zPct%", R.color.accent_blue)
            binding.txtZramPrimary.text = "${Formatters.formatBytes(snap.zramUsedBytes)} / ${Formatters.formatBytes(snap.zramTotalBytes)}"
            binding.txtZramSecondary.text = when {
                snap.zramAlgorithm != null -> "ZRAM (${snap.zramAlgorithm}) active"
                snap.zramSysfsRestricted -> "Kernel ZRAM active (sysfs masked)"
                else -> "Kernel Swap / ZRAM active"
            }
        } else {
            binding.meterZram.setProgress(0, "N/A", R.color.text_muted)
            binding.txtZramPrimary.text = "Unavailable / 0 B"
            binding.txtZramSecondary.text = "No kernel ZRAM or swap visible"
        }

        if (usb.hasUsbStorage) {
            val total = maxOf(usb.authorizedTotalBytes, usb.activeUsbTotalBytes, usb.removableVolumes.firstOrNull()?.totalBytes ?: 0L)
            val avail = maxOf(usb.authorizedAvailableBytes, usb.activeUsbAvailableBytes, usb.removableVolumes.firstOrNull()?.availableBytes ?: 0L)
            val used = (total - avail).coerceAtLeast(0L)
            val uPct = Formatters.percent(used, total)
            binding.meterUsb.setProgress(uPct, "$uPct%", R.color.status_ok)
            binding.txtUsbPrimary.text = if (total > 0) "${Formatters.formatBytes(avail)} free / ${Formatters.formatBytes(total)}" else "USB Attached"
            binding.txtUsbSecondary.text = "Master Cache: ${Formatters.formatBytes(cache.totalUsedBytes)} / ${Formatters.formatBytes(cache.effectiveCapBytes)}"
        } else {
            binding.meterUsb.setProgress(0, "--", R.color.status_warn)
            binding.txtUsbPrimary.text = if (usb.safelyDetached) "Safely Ejected" else "No USB Storage"
            binding.txtUsbSecondary.text = "Fallback cache: ${Formatters.formatBytes(cache.totalUsedBytes)}"
        }

        val flashUsed = (snap.internalStorageTotalBytes - snap.internalStorageFreeBytes).coerceAtLeast(0L)
        val tempStr = snap.thermalReadings.firstOrNull()?.let { "${String.format("%.1f", it.tempCelsius)}°C" } ?: "Temp N/A"
        val batStr = if (snap.batterySupported) "${snap.batteryPercent ?: "--"}%" else "AC / No Battery"
        binding.txtSensorsPrimary.text = "Flash: ${Formatters.formatBytes(flashUsed)} / ${Formatters.formatBytes(snap.internalStorageTotalBytes)}"
        binding.txtSensorsSecondary.text = "Thermal: $tempStr · Power: $batStr"
    }

    private fun refreshCloudAndRemote() {
        viewLifecycleOwner.lifecycleScope.launch {
            val settings = app.settingsStore.current
            val net = app.networkMonitor.status.value

            if (settings.offlineMode || !net.isConnected) {
                if (_binding == null) return@launch
                binding.txtNetPrimary.text = if (settings.offlineMode) "Offline Mode Enabled" else "No Internet"
                binding.txtNetSecondary.text = "Local USB, Media & Cache remain active"
                binding.txtGpuPrimary.text = "Offline"
                binding.txtGpuSecondary.text = "Remote GPU requires network"
                binding.txtAiPrimary.text = "Offline"
                binding.txtAiSecondary.text = "15B AI runs in cloud only"
                val sess = app.supabaseClient.session.value
                binding.txtCloudPrimary.text = if (sess != null) "${sess.email} (Offline)" else "Offline / Sign In Pending"
                return@launch
            }

            val (sbOk, gwPair, gpuStats, aiModels) = withContext(Dispatchers.IO) {
                val sb = app.supabaseClient.checkHealth()
                val gw = app.gatewayClient.checkGatewayHealth()
                val gpu = app.gatewayClient.fetchGpuStatus()
                val ai = app.gatewayClient.discoverAiModels()
                Quad(sb, gw, gpu, ai)
            }
            app.networkMonitor.updateProbes(sbOk, gwPair.first, gwPair.second)

            val quotaRes = if (app.supabaseClient.session.value != null) {
                app.supabaseClient.fetchStorageQuota()
            } else null

            if (_binding == null) return@launch

            binding.txtNetPrimary.text = "${net.transport.label} · ${if (sbOk) "Cloud OK" else "Cloud Down"}"
            binding.txtNetSecondary.text = if (gwPair.first) {
                "Car Gateway Connected (${gwPair.second ?: 0} ms)"
            } else {
                "Car Gateway not connected (configure in System)"
            }

            when (quotaRes) {
                is ApiResult.Ok -> {
                    val q = quotaRes.value
                    app.turboEngine.cachedQuota = q
                    binding.txtCloudPrimary.text = "${Formatters.formatBytes(q.usedStorageBytes)} / ${Formatters.formatBytes(q.totalQuotaBytes)}"
                    binding.txtCloudSecondary.text = "${q.source} (${q.tier}) · Not local storage"
                }
                is ApiResult.Err -> {
                    binding.txtCloudPrimary.text = "Quota Unavailable"
                    binding.txtCloudSecondary.text = quotaRes.message
                }
                null -> {
                    binding.txtCloudPrimary.text = "1 TB / 10 TB Cloud Vault"
                    binding.txtCloudSecondary.text = "Tap to log in & view your live Drive"
                }
            }

            if (gpuStats.online) {
                app.turboEngine.cachedGpuStatus = gpuStats
                val vramGb = String.format("%.1f GB", gpuStats.vramTotalMb / 1024.0)
                binding.txtGpuPrimary.text = "${gpuStats.gpuName} ($vramGb)"
                binding.txtGpuSecondary.text = "Util ${gpuStats.gpuUtilPct.toInt()}% · ${gpuStats.latencyMs}ms · ${gpuStats.statusNote}"
            } else {
                binding.txtGpuPrimary.text = "Unavailable (Offline)"
                binding.txtGpuSecondary.text = gpuStats.statusNote
            }

            when (aiModels) {
                is ApiResult.Ok -> {
                    val models = aiModels.value
                    app.turboEngine.cachedAiModels = models
                    app.turboEngine.updateCachedCounts()
                    val primary = models.firstOrNull { it.is15bTarget } ?: models.firstOrNull()
                    if (primary != null) {
                        binding.txtAiPrimary.text = "${primary.name} (${primary.parameterTier})"
                        binding.txtAiSecondary.text = "${models.size} cloud model(s) ready · Zero local RAM load"
                    } else {
                        binding.txtAiPrimary.text = "No Models Available"
                        binding.txtAiSecondary.text = "Gateway returned 0 active models"
                    }
                }
                is ApiResult.Err -> {
                    binding.txtAiPrimary.text = "Unavailable"
                    binding.txtAiSecondary.text = aiModels.message
                }
            }
        }
    }

    override fun onDestroyView() {
        _binding = null
        super.onDestroyView()
    }

    private data class Quad<A, B, C, D>(val a: A, val b: B, val c: C, val d: D)
}
