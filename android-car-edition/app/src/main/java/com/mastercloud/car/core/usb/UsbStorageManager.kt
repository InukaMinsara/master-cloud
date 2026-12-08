package com.mastercloud.car.core.usb

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbDevice
import android.hardware.usb.UsbManager
import android.net.Uri
import android.os.Build
import android.os.StatFs
import android.os.storage.StorageManager
import android.os.storage.StorageVolume
import android.provider.DocumentsContract
import androidx.core.content.ContextCompat
import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.system.SystemResourceMonitor
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.io.File

data class UsbHardwareDevice(
    val deviceName: String,
    val productName: String,
    val vendorId: Int,
    val productId: Int,
    val isMassStorage: Boolean,
)

data class StorageVolumeStats(
    val id: String,
    val label: String,
    val isRemovable: Boolean,
    val isPrimary: Boolean,
    val state: String,
    val mountPath: String?,
    val totalBytes: Long,
    val availableBytes: Long,
)

data class KernelSwapAuditReport(
    val kernelVersion: String,
    val activeSwapDevicesCount: Int,
    val swapSummary: String,
    val zramDetected: Boolean,
    val usbSwapSupported: Boolean,
    val usbSwapReason: String,
    val recommendedOperatingMode: String,
    val privilegedProbeAttempted: Boolean,
    val privilegedSuPresent: Boolean,
)

data class UsbStateSnapshot(
    val hardwareUsbDevices: List<UsbHardwareDevice>,
    val removableVolumes: List<StorageVolumeStats>,
    val authorizedTreeUri: String?,
    val authorizedTreeLabel: String?,
    val authorizedTotalBytes: Long,
    val authorizedAvailableBytes: Long,
    val activeUsbAppCacheDir: String?,
    val activeUsbTotalBytes: Long,
    val activeUsbAvailableBytes: Long,
    val hasUsbStorage: Boolean,
    val safelyDetached: Boolean,
    val lastEventMessage: String,
)

class UsbStorageManager(
    private val context: Context,
    private val settingsStore: AppSettingsStore,
    private val resourceMonitor: SystemResourceMonitor,
) {
    private val usbManager = context.getSystemService(Context.USB_SERVICE) as? UsbManager
    private val storageManager = context.getSystemService(Context.STORAGE_SERVICE) as? StorageManager

    private val _usbState = MutableStateFlow(scanInternal("Initialized"))
    val usbState: StateFlow<UsbStateSnapshot> = _usbState.asStateFlow()

    @Volatile
    private var safelyDetachedFlag = false

    @Volatile
    private var receiverRegistered = false

    private val usbReceiver = object : BroadcastReceiver() {
        override fun onReceive(ctx: Context?, intent: Intent?) {
            val action = intent?.action ?: return
            when (action) {
                UsbManager.ACTION_USB_DEVICE_ATTACHED,
                Intent.ACTION_MEDIA_MOUNTED -> {
                    safelyDetachedFlag = false
                    refresh("USB storage connected")
                }
                UsbManager.ACTION_USB_DEVICE_DETACHED,
                Intent.ACTION_MEDIA_EJECT,
                Intent.ACTION_MEDIA_UNMOUNTED,
                Intent.ACTION_MEDIA_BAD_REMOVAL,
                Intent.ACTION_MEDIA_REMOVED -> {
                    safelyDetachedFlag = true
                    refresh("USB disconnected ($action) — safely switched to internal fallback")
                }
            }
        }
    }

    fun registerListeners() {
        if (receiverRegistered) return
        receiverRegistered = true
        val usbFilter = IntentFilter().apply {
            addAction(UsbManager.ACTION_USB_DEVICE_ATTACHED)
            addAction(UsbManager.ACTION_USB_DEVICE_DETACHED)
        }
        ContextCompat.registerReceiver(context, usbReceiver, usbFilter, ContextCompat.RECEIVER_NOT_EXPORTED)

        val mediaFilter = IntentFilter().apply {
            addAction(Intent.ACTION_MEDIA_MOUNTED)
            addAction(Intent.ACTION_MEDIA_EJECT)
            addAction(Intent.ACTION_MEDIA_UNMOUNTED)
            addAction(Intent.ACTION_MEDIA_BAD_REMOVAL)
            addAction(Intent.ACTION_MEDIA_REMOVED)
            addDataScheme("file")
        }
        ContextCompat.registerReceiver(context, usbReceiver, mediaFilter, ContextCompat.RECEIVER_EXPORTED)
    }

    fun unregisterListeners() {
        if (!receiverRegistered) return
        receiverRegistered = false
        try {
            context.unregisterReceiver(usbReceiver)
        } catch (_: Throwable) {
        }
    }

    fun refresh(eventMessage: String = "USB state refreshed"): UsbStateSnapshot {
        val snap = scanInternal(eventMessage)
        _usbState.value = snap
        return snap
    }

    fun authorizeUsbTreeUri(uri: Uri) {
        val flags = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
        try {
            context.contentResolver.takePersistableUriPermission(uri, flags)
        } catch (_: Throwable) {
            try {
                context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (_: Throwable) {
            }
        }
        safelyDetachedFlag = false
        settingsStore.update { it.copy(usbTreeUri = uri.toString()) }
        refresh("USB folder authorized via Storage Access Framework")
    }

    fun clearAuthorizedUsbTree() {
        val old = settingsStore.current.usbTreeUri
        if (old.isNotBlank()) {
            try {
                context.contentResolver.releasePersistableUriPermission(
                    Uri.parse(old),
                    Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                )
            } catch (_: Throwable) {
            }
        }
        settingsStore.update { it.copy(usbTreeUri = "") }
        refresh("USB SAF permission released")
    }

    fun safelyPrepareRemoval(): UsbStateSnapshot {
        safelyDetachedFlag = true
        return refresh("Safe USB removal prepared — cache writes paused & internal fallback active")
    }

    fun resumeUsbAfterAttach(): UsbStateSnapshot {
        safelyDetachedFlag = false
        return refresh("USB cache resumed")
    }

    /**
     * Read-only kernel & swap audit. Never modifies system partitions, never formats USB,
     * and never executes root unless the user explicitly enables allowKernelSwapProbe.
     */
    fun performKernelSwapAudit(explicitUserAuthorizedProbe: Boolean): KernelSwapAuditReport {
        val kernelVer = try {
            val f = File("/proc/version")
            if (f.canRead()) f.readText().trim().take(120) else "Unavailable (${Build.VERSION.RELEASE})"
        } catch (_: Throwable) {
            "Unavailable"
        }

        val snapshot = resourceMonitor.captureSnapshot()
        val swaps = snapshot.swapDevices
        val swapSummary = if (swaps.isNotEmpty()) {
            swaps.joinToString("; ") {
                "${it.devicePath} (${it.type}, ${it.sizeBytes / (1024 * 1024)} MB)"
            }
        } else if (snapshot.swapTotalBytes > 0) {
            "Kernel swap active (${snapshot.swapTotalBytes / (1024 * 1024)} MB total in /proc/meminfo; /proc/swaps masked by SELinux)"
        } else {
            "No active swap devices visible"
        }

        var suPresent = false
        if (explicitUserAuthorizedProbe) {
            suPresent = listOf("/system/xbin/su", "/system/bin/su", "/sbin/su", "/su/bin/su")
                .any { File(it).exists() }
        }

        val usbSwapSupported = false // Unprivileged Android 15 apps cannot invoke mkswap/swapon on USB
        val reason = if (explicitUserAuthorizedProbe && suPresent) {
            "su binary detected, but USB flash swap is disabled by default for flash wear protection & non-root safety. App uses bounded USB Cache mode instead."
        } else {
            "Android 15 app sandbox + SELinux enforces CAP_SYS_ADMIN for swapon(2)/mkswap. Standard APK cannot mount a USB flash drive as Linux kernel swap without custom root/kernel support. Using safe bounded USB Cache/Buffer mode instead."
        }

        return KernelSwapAuditReport(
            kernelVersion = kernelVer,
            activeSwapDevicesCount = swaps.size,
            swapSummary = swapSummary,
            zramDetected = snapshot.zramSupported,
            usbSwapSupported = usbSwapSupported,
            usbSwapReason = reason,
            recommendedOperatingMode = "Bounded 5 GB USB Cache + Media Buffer + Download Staging (Zero Root, Safe Eject)",
            privilegedProbeAttempted = explicitUserAuthorizedProbe,
            privilegedSuPresent = suPresent,
        )
    }

    private fun scanInternal(eventMessage: String): UsbStateSnapshot {
        val hwList = mutableListOf<UsbHardwareDevice>()
        try {
            usbManager?.deviceList?.values?.forEach { dev: UsbDevice ->
                var massStorage = dev.deviceClass == UsbConstants.USB_CLASS_MASS_STORAGE
                if (!massStorage) {
                    for (i in 0 until dev.interfaceCount) {
                        if (dev.getInterface(i).interfaceClass == UsbConstants.USB_CLASS_MASS_STORAGE) {
                            massStorage = true
                            break
                        }
                    }
                }
                hwList.add(
                    UsbHardwareDevice(
                        deviceName = dev.deviceName,
                        productName = dev.productName ?: "USB Device (${dev.vendorId}:${dev.productId})",
                        vendorId = dev.vendorId,
                        productId = dev.productId,
                        isMassStorage = massStorage
                    )
                )
            }
        } catch (_: Throwable) {
        }

        val removableVolumes = mutableListOf<StorageVolumeStats>()
        try {
            val volumes: List<StorageVolume> = storageManager?.storageVolumes ?: emptyList()
            for (vol in volumes) {
                if (!vol.isRemovable && vol.isPrimary) continue
                val dir = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) vol.directory else null
                var total = 0L
                var avail = 0L
                if (dir != null && dir.exists()) {
                    try {
                        val st = StatFs(dir.absolutePath)
                        total = st.totalBytes
                        avail = st.availableBytes
                    } catch (_: Throwable) {
                    }
                }
                removableVolumes.add(
                    StorageVolumeStats(
                        id = vol.uuid ?: vol.getDescription(context),
                        label = vol.getDescription(context) ?: "External USB Volume",
                        isRemovable = vol.isRemovable,
                        isPrimary = vol.isPrimary,
                        state = vol.state,
                        mountPath = dir?.absolutePath,
                        totalBytes = total,
                        availableBytes = avail
                    )
                )
            }
        } catch (_: Throwable) {
        }

        // Check app-specific external cache directories on secondary/USB volumes (index > 0)
        var usbCacheDir: String? = null
        var usbCacheDirTotal = 0L
        var usbCacheDirAvail = 0L
        try {
            val extCaches = context.getExternalCacheDirs()
            if (extCaches.size > 1) {
                for (idx in 1 until extCaches.size) {
                    val dir = extCaches[idx]
                    if (dir != null && dir.exists()) {
                        val st = StatFs(dir.absolutePath)
                        if (st.totalBytes > 0) {
                            usbCacheDir = dir.absolutePath
                            usbCacheDirTotal = st.totalBytes
                            usbCacheDirAvail = st.availableBytes
                            break
                        }
                    }
                }
            }
        } catch (_: Throwable) {
        }

        // Check SAF persisted tree URI
        val savedTree = settingsStore.current.usbTreeUri
        var treeLabel: String? = null
        var treeTotal = 0L
        var treeAvail = 0L
        var validTreeUri: String? = null
        if (savedTree.isNotBlank()) {
            try {
                val uri = Uri.parse(savedTree)
                val docId = DocumentsContract.getTreeDocumentId(uri)
                val docUri = DocumentsContract.buildDocumentUriUsingTree(uri, docId)
                context.contentResolver.query(
                    docUri,
                    arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME),
                    null, null, null
                )?.use { cursor ->
                    if (cursor.moveToFirst()) {
                        treeLabel = cursor.getString(0) ?: docId
                        validTreeUri = savedTree
                    }
                }
                // Match against removable volume stats if mount path matches UUID/label, else query PFD statvfs
                val matchedVol = removableVolumes.firstOrNull { vol ->
                    docId.contains(vol.id, ignoreCase = true) || (vol.totalBytes > 0)
                }
                if (matchedVol != null && matchedVol.totalBytes > 0) {
                    treeTotal = matchedVol.totalBytes
                    treeAvail = matchedVol.availableBytes
                } else {
                    context.contentResolver.openFileDescriptor(docUri, "r")?.use { pfd ->
                        val sv = android.system.Os.fstatvfs(pfd.fileDescriptor)
                        treeTotal = sv.f_blocks * sv.f_frsize
                        treeAvail = sv.f_bavail * sv.f_frsize
                    }
                }
            } catch (_: Throwable) {
                validTreeUri = null
            }
        }

        val hasUsb = !safelyDetachedFlag && (
            removableVolumes.any { it.isRemovable && it.state == android.os.Environment.MEDIA_MOUNTED } ||
                validTreeUri != null ||
                usbCacheDir != null ||
                hwList.any { it.isMassStorage }
            )

        return UsbStateSnapshot(
            hardwareUsbDevices = hwList,
            removableVolumes = removableVolumes,
            authorizedTreeUri = validTreeUri,
            authorizedTreeLabel = treeLabel,
            authorizedTotalBytes = treeTotal,
            authorizedAvailableBytes = treeAvail,
            activeUsbAppCacheDir = usbCacheDir,
            activeUsbTotalBytes = usbCacheDirTotal,
            activeUsbAvailableBytes = usbCacheDirAvail,
            hasUsbStorage = hasUsb,
            safelyDetached = safelyDetachedFlag,
            lastEventMessage = eventMessage
        )
    }
}
