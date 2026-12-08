package com.mastercloud.car.core.cache

import android.content.ComponentCallbacks2
import android.content.Context
import android.graphics.Bitmap
import android.net.Uri
import android.provider.DocumentsContract
import android.util.LruCache
import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.usb.UsbStorageManager
import java.io.File
import java.io.InputStream
import java.io.OutputStream

enum class CacheBucket(val folderName: String, val label: String) {
    APP_CACHE("app_cache", "Application Cache"),
    MEDIA_BUFFER("media_buffer", "Media Buffering"),
    TEMP_PROCESSING("temp_processing", "Temporary Processing"),
    OFFLINE_DRIVE("offline_drive", "Offline Content Cache"),
    DOWNLOAD_STAGING("download_staging", "Download Staging Area"),
}

data class CacheUsageSnapshot(
    val usingUsbBacking: Boolean,
    val backingPathLabel: String,
    val targetAllocationBytes: Long,
    val effectiveCapBytes: Long,
    val totalUsedBytes: Long,
    val bucketUsedBytes: Map<CacheBucket, Long>,
    val bitmapCacheSizeKb: Int,
    val bitmapCacheMaxKb: Int,
)

class CacheManager(
    private val context: Context,
    private val settingsStore: AppSettingsStore,
    private val usbStorageManager: UsbStorageManager,
) {
    @Volatile
    private var bitmapCache: LruCache<String, Bitmap> = buildBitmapCache(settingsStore.current.lowRamMode)

    private fun buildBitmapCache(lowRam: Boolean): LruCache<String, Bitmap> {
        val maxBytes = if (lowRam) 6 * 1024 * 1024 else 20 * 1024 * 1024
        val maxKb = maxBytes / 1024
        return object : LruCache<String, Bitmap>(maxKb) {
            override fun sizeOf(key: String, value: Bitmap): Int {
                return (value.allocationByteCount / 1024).coerceAtLeast(1)
            }
        }
    }

    fun getBitmap(key: String): Bitmap? = bitmapCache.get(key)

    fun putBitmap(key: String, bmp: Bitmap) {
        if (!bmp.isRecycled) {
            bitmapCache.put(key, bmp)
        }
    }

    fun onTrimMemory(level: Int) {
        when {
            level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW ||
                level >= ComponentCallbacks2.TRIM_MEMORY_MODERATE -> {
                bitmapCache.evictAll()
            }
            level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_MODERATE -> {
                bitmapCache.trimToSize(bitmapCache.maxSize() / 2)
            }
        }
    }

    fun reconfigureForLowRam(lowRam: Boolean) {
        bitmapCache.evictAll()
        bitmapCache = buildBitmapCache(lowRam)
    }

    /**
     * Resolves active cache root:
     * 1. Secondary/USB app external cache dir if mounted and not safely detached
     * 2. Internal app cache dir (bounded tightly for 32GB internal flash)
     * Note: User-authorized USB SAF tree (`MasterCloudCache/`) is also written safely for offline Drive & staging.
     */
    fun getActiveLocalCacheRoot(): Pair<File, Boolean> {
        val usb = usbStorageManager.usbState.value
        if (!usb.safelyDetached && !usb.activeUsbAppCacheDir.isNullOrBlank()) {
            val usbDir = File(usb.activeUsbAppCacheDir, "MasterCloudCache")
            if (usbDir.exists() || usbDir.mkdirs()) {
                return usbDir to true
            }
        }
        val internal = File(context.cacheDir, "MasterCloudCache")
        if (!internal.exists()) internal.mkdirs()
        return internal to false
    }

    fun getBucketDir(bucket: CacheBucket): File {
        val (root, _) = getActiveLocalCacheRoot()
        val dir = File(root, bucket.folderName)
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    fun computeSnapshot(): CacheUsageSnapshot {
        val settings = settingsStore.current
        val usb = usbStorageManager.usbState.value
        val (localRoot, isUsbAppDir) = getActiveLocalCacheRoot()

        val bucketSizes = mutableMapOf<CacheBucket, Long>()
        var totalUsed = 0L
        for (bucket in CacheBucket.entries) {
            val size = dirSizeBytes(File(localRoot, bucket.folderName))
            bucketSizes[bucket] = size
            totalUsed += size
        }

        // Also count SAF USB MasterCloudCache if authorized and distinct
        var usingSafUsb = false
        var safAvail = 0L
        if (!usb.safelyDetached && !usb.authorizedTreeUri.isNullOrBlank()) {
            usingSafUsb = true
            safAvail = usb.authorizedAvailableBytes
            val safUsage = measureSafCacheUsage(Uri.parse(usb.authorizedTreeUri))
            for ((b, bytes) in safUsage) {
                bucketSizes[b] = (bucketSizes[b] ?: 0L) + bytes
                totalUsed += bytes
            }
        }

        val usingUsb = isUsbAppDir || usingSafUsb
        val availForCap = when {
            isUsbAppDir && usb.activeUsbAvailableBytes > 0 -> usb.activeUsbAvailableBytes
            usingSafUsb && safAvail > 0 -> safAvail
            else -> localRoot.usableSpace
        }
        // Always leave at least 256MB breathing room so user USB files or internal flash never choke
        val maxSafeCap = (availForCap + totalUsed - 256L * 1024L * 1024L).coerceAtLeast(128L * 1024L * 1024L)
        val desiredTarget = if (usingUsb) settings.usbCacheTargetBytes else minOf(settings.usbCacheTargetBytes, 512L * 1024L * 1024L)
        val effectiveCap = minOf(desiredTarget, maxSafeCap)

        val backingLabel = when {
            isUsbAppDir -> "USB App Volume (${localRoot.absolutePath})"
            usingSafUsb -> "USB SAF Volume (${usb.authorizedTreeLabel ?: "USB"}/MasterCloudCache)"
            else -> "Internal Flash Fallback (32GB bounded <= 512MB)"
        }

        return CacheUsageSnapshot(
            usingUsbBacking = usingUsb,
            backingPathLabel = backingLabel,
            targetAllocationBytes = settings.usbCacheTargetBytes,
            effectiveCapBytes = effectiveCap,
            totalUsedBytes = totalUsed,
            bucketUsedBytes = bucketSizes,
            bitmapCacheSizeKb = bitmapCache.size(),
            bitmapCacheMaxKb = bitmapCache.maxSize(),
        )
    }

    /**
     * Writes a file safely into the chosen cache bucket (preferring authorized USB SAF MasterCloudCache
     * for offline/staging when mounted, with automatic internal fallback and LRU cap enforcement).
     */
    fun writeToCache(
        bucket: CacheBucket,
        safeFileName: String,
        mimeType: String,
        writer: (OutputStream) -> Unit,
    ): Pair<String, Boolean> {
        enforceCapBeforeWrite(bucket)
        val usb = usbStorageManager.usbState.value
        if (!usb.safelyDetached && !usb.authorizedTreeUri.isNullOrBlank()) {
            try {
                val treeUri = Uri.parse(usb.authorizedTreeUri)
                val docUri = createOrReplaceSafFile(treeUri, bucket.folderName, safeFileName, mimeType)
                if (docUri != null) {
                    context.contentResolver.openOutputStream(docUri, "wt")?.use { out ->
                        writer(out)
                    }
                    return docUri.toString() to true
                }
            } catch (_: Throwable) {
                // Fall back to File cache if SAF USB was removed mid-flight
            }
        }
        val target = File(getBucketDir(bucket), sanitizeFileName(safeFileName))
        val tmp = File(getBucketDir(bucket), ".tmp_${System.currentTimeMillis()}_${sanitizeFileName(safeFileName)}")
        tmp.outputStream().use { out -> writer(out) }
        if (target.exists()) target.delete()
        if (!tmp.renameTo(target)) {
            tmp.copyTo(target, overwrite = true)
            tmp.delete()
        }
        return target.absolutePath to usbStorageManager.usbState.value.let { !it.safelyDetached && !it.activeUsbAppCacheDir.isNullOrBlank() }
    }

    fun openCachedInputStream(pathOrUri: String): InputStream? {
        return try {
            if (pathOrUri.startsWith("content://")) {
                context.contentResolver.openInputStream(Uri.parse(pathOrUri))
            } else {
                val f = File(pathOrUri)
                if (f.exists() && f.canRead()) f.inputStream() else null
            }
        } catch (_: Throwable) {
            null
        }
    }

    fun clearBucket(bucket: CacheBucket): Int {
        var deleted = 0
        val (localRoot, _) = getActiveLocalCacheRoot()
        deleted += deleteChildren(File(localRoot, bucket.folderName))
        val usb = usbStorageManager.usbState.value
        if (!usb.safelyDetached && !usb.authorizedTreeUri.isNullOrBlank()) {
            deleted += clearSafSubdir(Uri.parse(usb.authorizedTreeUri), bucket.folderName)
        }
        return deleted
    }

    fun clearAllCaches(): Int {
        bitmapCache.evictAll()
        var total = 0
        for (b in CacheBucket.entries) {
            total += clearBucket(b)
        }
        return total
    }

    private fun enforceCapBeforeWrite(priorityBucket: CacheBucket) {
        val snap = computeSnapshot()
        if (snap.totalUsedBytes < snap.effectiveCapBytes) return
        // Evict oldest files from non-offline buckets first
        val (localRoot, _) = getActiveLocalCacheRoot()
        val order = listOf(
            CacheBucket.TEMP_PROCESSING,
            CacheBucket.MEDIA_BUFFER,
            CacheBucket.APP_CACHE,
            CacheBucket.DOWNLOAD_STAGING,
            CacheBucket.OFFLINE_DRIVE
        ).filter { it != priorityBucket } + priorityBucket

        var reclaimed = 0L
        val needed = (snap.totalUsedBytes - (snap.effectiveCapBytes * 0.85).toLong()).coerceAtLeast(0L)
        for (bucket in order) {
            val files = File(localRoot, bucket.folderName).listFiles()?.sortedBy { it.lastModified() } ?: continue
            for (f in files) {
                if (reclaimed >= needed) return
                val len = f.length()
                if (f.delete()) reclaimed += len
            }
        }
    }

    private fun createOrReplaceSafFile(treeUri: Uri, bucketFolder: String, fileName: String, mimeType: String): Uri? {
        val resolver = context.contentResolver
        val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
        val rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId)
        val appFolderUri = findOrCreateSafFolder(treeUri, rootDocUri, "MasterCloudCache") ?: return null
        val bucketUri = findOrCreateSafFolder(treeUri, appFolderUri, bucketFolder) ?: return null
        val cleanName = sanitizeFileName(fileName)
        findSafChildByName(treeUri, bucketUri, cleanName)?.let { existing ->
            try {
                DocumentsContract.deleteDocument(resolver, existing.first)
            } catch (_: Throwable) {
            }
        }
        return DocumentsContract.createDocument(resolver, bucketUri, mimeType.ifBlank { "application/octet-stream" }, cleanName)
    }

    private fun findOrCreateSafFolder(treeUri: Uri, parentDocUri: Uri, name: String): Uri? {
        findSafChildByName(treeUri, parentDocUri, name)?.let {
            if (it.second == DocumentsContract.Document.MIME_TYPE_DIR) return it.first
        }
        return DocumentsContract.createDocument(context.contentResolver, parentDocUri, DocumentsContract.Document.MIME_TYPE_DIR, name)
    }

    private fun findSafChildByName(treeUri: Uri, parentDocUri: Uri, targetName: String): Pair<Uri, String>? {
        val parentId = DocumentsContract.getDocumentId(parentDocUri)
        val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId)
        context.contentResolver.query(
            childrenUri,
            arrayOf(
                DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                DocumentsContract.Document.COLUMN_MIME_TYPE
            ),
            null, null, null
        )?.use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0) ?: continue
                val name = c.getString(1) ?: continue
                val mime = c.getString(2) ?: ""
                if (name == targetName) {
                    return DocumentsContract.buildDocumentUriUsingTree(treeUri, id) to mime
                }
            }
        }
        return null
    }

    private fun measureSafCacheUsage(treeUri: Uri): Map<CacheBucket, Long> {
        val map = mutableMapOf<CacheBucket, Long>()
        try {
            val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
            val rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId)
            val appFolder = findSafChildByName(treeUri, rootDocUri, "MasterCloudCache") ?: return map
            for (bucket in CacheBucket.entries) {
                val bFolder = findSafChildByName(treeUri, appFolder.first, bucket.folderName) ?: continue
                val bId = DocumentsContract.getDocumentId(bFolder.first)
                val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, bId)
                var sum = 0L
                context.contentResolver.query(
                    childrenUri,
                    arrayOf(DocumentsContract.Document.COLUMN_SIZE),
                    null, null, null
                )?.use { c ->
                    while (c.moveToNext()) {
                        sum += c.getLong(0).coerceAtLeast(0L)
                    }
                }
                map[bucket] = sum
            }
        } catch (_: Throwable) {
        }
        return map
    }

    private fun clearSafSubdir(treeUri: Uri, bucketFolder: String): Int {
        var count = 0
        try {
            val rootDocId = DocumentsContract.getTreeDocumentId(treeUri)
            val rootDocUri = DocumentsContract.buildDocumentUriUsingTree(treeUri, rootDocId)
            val appFolder = findSafChildByName(treeUri, rootDocUri, "MasterCloudCache") ?: return 0
            val bFolder = findSafChildByName(treeUri, appFolder.first, bucketFolder) ?: return 0
            val bId = DocumentsContract.getDocumentId(bFolder.first)
            val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, bId)
            val toDelete = mutableListOf<Uri>()
            context.contentResolver.query(
                childrenUri,
                arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID),
                null, null, null
            )?.use { c ->
                while (c.moveToNext()) {
                    val docId = c.getString(0) ?: continue
                    toDelete.add(DocumentsContract.buildDocumentUriUsingTree(treeUri, docId))
                }
            }
            for (u in toDelete) {
                if (DocumentsContract.deleteDocument(context.contentResolver, u)) count++
            }
        } catch (_: Throwable) {
        }
        return count
    }

    private fun dirSizeBytes(dir: File): Long {
        if (!dir.exists()) return 0L
        var total = 0L
        dir.listFiles()?.forEach { child ->
            total += if (child.isDirectory) dirSizeBytes(child) else child.length()
        }
        return total
    }

    private fun deleteChildren(dir: File): Int {
        if (!dir.exists()) return 0
        var count = 0
        dir.listFiles()?.forEach { child ->
            if (child.isDirectory) count += deleteChildren(child)
            if (child.delete()) count++
        }
        return count
    }

    fun sanitizeFileName(name: String): String {
        return name.replace(Regex("[^a-zA-Z0-9._-]"), "_").take(120).ifBlank { "cached_item" }
    }
}
