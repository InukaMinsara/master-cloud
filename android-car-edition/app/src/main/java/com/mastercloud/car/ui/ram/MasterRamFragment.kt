package com.mastercloud.car.ui.ram

import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.SeekBar
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.core.cache.CacheBucket
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentMasterRamBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MasterRamFragment : Fragment() {

    private var _binding: FragmentMasterRamBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private val usbTreePicker = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
        if (uri != null) {
            app.usbStorageManager.authorizeUsbTreeUri(uri)
            Toast.makeText(requireContext(), "USB root authorized for Master Cloud Cache (non-destructive).", Toast.LENGTH_SHORT).show()
            refreshDiagnostics(explicitProbe = false)
        }
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterRamBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        val currentGb = (app.settingsStore.current.usbCacheTargetBytes / (1024L * 1024L * 1024L)).toInt().coerceIn(1, 12)
        binding.seekUsbAllocation.progress = currentGb

        binding.seekUsbAllocation.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {
                val gb = progress.coerceAtLeast(1)
                binding.txtUsbAllocationLabel.text =
                    "Target USB Cache Cap: $gb.0 GB (Remaining USB space reserved for your files)"
            }

            override fun onStartTrackingTouch(seekBar: SeekBar?) {}
            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                val gb = (seekBar?.progress ?: 5).coerceAtLeast(1)
                app.settingsStore.update { it.copy(usbCacheTargetBytes = gb.toLong() * 1024L * 1024L * 1024L) }
                refreshDiagnostics(explicitProbe = false)
            }
        })

        binding.btnSelectUsbTree.setOnClickListener {
            usbTreePicker.launch(null)
        }

        binding.btnSafeRemoveUsb.setOnClickListener {
            val usb = app.usbStorageManager.usbState.value
            if (usb.safelyDetached) {
                app.usbStorageManager.resumeUsbAfterAttach()
                Toast.makeText(requireContext(), "USB cache pool re-enabled.", Toast.LENGTH_SHORT).show()
            } else {
                app.usbStorageManager.safelyPrepareRemoval()
                Toast.makeText(requireContext(), "USB cache writes paused. Safe to unplug USB drive.", Toast.LENGTH_LONG).show()
            }
            refreshDiagnostics(explicitProbe = false)
        }

        binding.btnRefreshUsb.setOnClickListener {
            app.usbStorageManager.refresh("Manual rescan")
            refreshDiagnostics(explicitProbe = false)
        }

        binding.btnPurgeCache.setOnClickListener {
            AlertDialog.Builder(requireContext())
                .setTitle("Clear Master Cache Pool?")
                .setMessage("Only deletes temporary files inside MasterCloudCache/. Your personal USB files are never touched.")
                .setPositiveButton("Clear Cache") { _, _ ->
                    viewLifecycleOwner.lifecycleScope.launch {
                        val deleted = withContext(Dispatchers.IO) { app.cacheManager.clearAllCaches() }
                        Toast.makeText(requireContext(), "Cleared $deleted cached item(s).", Toast.LENGTH_SHORT).show()
                        refreshDiagnostics(explicitProbe = false)
                    }
                }
                .setNegativeButton("Cancel", null)
                .show()
        }

        binding.btnRunReadOnlyAudit.setOnClickListener {
            refreshDiagnostics(explicitProbe = false)
            Toast.makeText(requireContext(), "Read-only kernel & swap audit refreshed.", Toast.LENGTH_SHORT).show()
        }

        binding.btnAuthorizedCompatTest.setOnClickListener {
            AlertDialog.Builder(requireContext())
                .setTitle("Authorized Kernel Swap Compatibility Check")
                .setMessage(
                    "This check inspects /proc/swaps, kernel version, and checks whether root (su) is present WITHOUT modifying any system partition, formatting USB storage, or auto-rooting.\n\nProceed with explicitly authorized check?"
                )
                .setPositiveButton("Run Authorized Check") { _, _ ->
                    app.settingsStore.update { it.copy(allowKernelSwapProbe = true) }
                    refreshDiagnostics(explicitProbe = true)
                }
                .setNegativeButton("Keep Read-Only", null)
                .show()
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.usbStorageManager.usbState.collect {
                if (_binding != null) refreshDiagnostics(explicitProbe = false)
            }
        }

        refreshDiagnostics(explicitProbe = false)
    }

    private fun refreshDiagnostics(explicitProbe: Boolean) {
        viewLifecycleOwner.lifecycleScope.launch {
            val data = withContext(Dispatchers.IO) {
                val sys = app.resourceMonitor.captureSnapshot()
                val usb = app.usbStorageManager.refresh("Diagnostics")
                val cache = app.cacheManager.computeSnapshot()
                val audit = app.usbStorageManager.performKernelSwapAudit(
                    explicitUserAuthorizedProbe = explicitProbe && app.settingsStore.current.allowKernelSwapProbe
                )
                listOf(sys, usb, cache, audit)
            }
            if (_binding == null) return@launch

            val sys = data[0] as com.mastercloud.car.core.system.SystemSnapshot
            val usb = data[1] as com.mastercloud.car.core.usb.UsbStateSnapshot
            val cache = data[2] as com.mastercloud.car.core.cache.CacheUsageSnapshot
            val audit = data[3] as com.mastercloud.car.core.usb.KernelSwapAuditReport

            // 1. Physical RAM
            binding.txtRamVal.text = "${Formatters.formatBytes(sys.usedRamBytes)} / ${Formatters.formatBytes(sys.totalRamBytes)}"
            binding.txtRamDetail.text =
                "Free: ${Formatters.formatBytes(sys.availRamBytes)}\nBuffers: ${Formatters.formatBytes(sys.memInfoBuffersBytes)} · Page Cache: ${Formatters.formatBytes(sys.memInfoCachedBytes)}\nApp Heap: ${Formatters.formatBytes(sys.appHeapUsedBytes)} / ${Formatters.formatBytes(sys.appHeapMaxBytes)}"

            // 2. ZRAM
            binding.txtZramVal.text = if (sys.zramSupported) {
                "${Formatters.formatBytes(sys.zramUsedBytes)} / ${Formatters.formatBytes(sys.zramTotalBytes)}"
            } else {
                "Unavailable (0 B)"
            }
            binding.txtZramDetail.text = when {
                !sys.zramSupported -> "No active ZRAM block device detected"
                sys.zramSysfsRestricted -> "Active in kernel; /sys/block/zram0 masked by Android 15 SELinux"
                else -> "Algorithm: ${sys.zramAlgorithm ?: "default"}"
            }

            // 3. Swap
            val swapUsed = (sys.swapTotalBytes - sys.swapFreeBytes).coerceAtLeast(0L)
            binding.txtSwapVal.text = "${Formatters.formatBytes(swapUsed)} / ${Formatters.formatBytes(sys.swapTotalBytes)}"
            binding.txtSwapDetail.text = if (sys.swapDevices.isNotEmpty()) {
                sys.swapDevices.joinToString("\n") { "${it.devicePath}: ${Formatters.formatBytes(it.usedBytes)} / ${Formatters.formatBytes(it.sizeBytes)}" }
            } else if (sys.swapTotalBytes > 0) {
                "Kernel swap pool present; /proc/swaps device list masked by SELinux"
            } else {
                "No kernel swap partition/file active"
            }

            // 4. USB Cache Pool
            binding.txtUsbCacheVal.text = "${Formatters.formatBytes(cache.totalUsedBytes)} / ${Formatters.formatBytes(cache.effectiveCapBytes)}"
            binding.txtUsbCacheDetail.text = if (cache.usingUsbBacking) {
                "Backing: Active USB Storage\n(Strictly disk cache, NOT physical RAM)"
            } else {
                "Backing: Internal 32GB Flash Fallback\n(Authorize USB drive for 5GB pool)"
            }

            // USB Hardware Summary
            val usbSummary = buildString {
                if (usb.safelyDetached) {
                    appendLine("Status: SAFELY EJECTED (writes paused; internal fallback active)")
                } else if (usb.hasUsbStorage) {
                    appendLine("Status: USB STORAGE CONNECTED")
                } else {
                    appendLine("Status: No external USB storage authorized or mounted")
                }
                if (usb.authorizedTreeUri != null) {
                    val reserved = (usb.authorizedAvailableBytes - cache.effectiveCapBytes).coerceAtLeast(0L)
                    appendLine("SAF Volume (${usb.authorizedTreeLabel}): Total ${Formatters.formatBytes(usb.authorizedTotalBytes)} | Free ${Formatters.formatBytes(usb.authorizedAvailableBytes)}")
                    appendLine("Reserved for User Files: ~${Formatters.formatBytes(reserved)}")
                }
                for (vol in usb.removableVolumes) {
                    appendLine("Volume: ${vol.label} [${vol.state}] ${Formatters.formatBytes(vol.availableBytes)} free / ${Formatters.formatBytes(vol.totalBytes)}")
                }
                for (dev in usb.hardwareUsbDevices) {
                    appendLine("USB Host: ${dev.productName} (${if (dev.isMassStorage) "Mass Storage" else "USB Device"})")
                }
            }.trim()
            binding.txtUsbHardwareSummary.text = usbSummary

            binding.btnSafeRemoveUsb.text = if (usb.safelyDetached) "Resume USB Cache" else "Safe Eject Cache"

            val gb = (cache.targetAllocationBytes / (1024L * 1024L * 1024L)).toInt()
            binding.txtUsbAllocationLabel.text =
                "Target USB Cache Cap: $gb.0 GB (Effective safe cap: ${Formatters.formatBytes(cache.effectiveCapBytes)})"

            binding.txtCacheBuckets.text = CacheBucket.entries.joinToString("\n") { b ->
                "• ${b.label}: ${Formatters.formatBytes(cache.bucketUsedBytes[b] ?: 0L)}"
            } + "\n• Bitmap LRU (RAM): ${cache.bitmapCacheSizeKb} KB / ${cache.bitmapCacheMaxKb} KB"

            binding.txtKernelAuditReport.text = buildString {
                appendLine("Mode: ${if (audit.privilegedProbeAttempted) "Authorized Compatibility Check" else "Read-Only Diagnostic"}")
                appendLine("Kernel: ${audit.kernelVersion}")
                appendLine("ZRAM Detected: ${if (audit.zramDetected) "YES" else "NO"}")
                appendLine("Active Swaps: ${audit.swapSummary}")
                appendLine("USB-Backed Swap Supported: ${if (audit.usbSwapSupported) "YES" else "NO (Sandboxed / Non-Root)"}")
                if (audit.privilegedProbeAttempted) {
                    appendLine("Root Binary Check: ${if (audit.privilegedSuPresent) "su present" else "Not rooted (stock Android 15)"}")
                }
                appendLine("Details: ${audit.usbSwapReason}")
                append("Active Engine: ${audit.recommendedOperatingMode}")
            }
        }
    }

    override fun onDestroyView() {
        _binding = null
        super.onDestroyView()
    }
}
