package com.mastercloud.car.playback

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import android.provider.MediaStore
import com.mastercloud.car.core.cache.CacheManager
import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.usb.UsbStorageManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class VideoLibraryItem(
    val id: String,
    val title: String,
    val sourceType: String, // USB, LOCAL, DRIVE
    val uriOrUrl: String,
    val sizeBytes: Long,
    val durationMs: Long,
    val width: Int,
    val height: Int,
    val mimeType: String,
    val storagePath: String? = null,
)

class MediaScannerRepository(
    private val context: Context,
    private val settingsStore: AppSettingsStore,
    private val usbStorageManager: UsbStorageManager,
    private val cacheManager: CacheManager,
) {
    private val videoExts = setOf("mp4", "mkv", "avi", "mov", "webm", "m4v", "ts", "3gp")
    private val audioExts = setOf("mp3", "flac", "m4a", "wav", "ogg", "aac", "opus", "wma")

    suspend fun scanVideos(): List<VideoLibraryItem> = withContext(Dispatchers.IO) {
        val items = mutableListOf<VideoLibraryItem>()
        val seenNames = HashSet<String>()

        // 1. Scan SAF USB root if authorized (catches unindexed USB flash drives immediately)
        val usb = usbStorageManager.usbState.value
        if (!usb.safelyDetached && !usb.authorizedTreeUri.isNullOrBlank()) {
            scanSafTree(Uri.parse(usb.authorizedTreeUri), isVideo = true, maxDepth = 4) { docUri, name, size, mime ->
                val key = "${name}_$size"
                if (seenNames.add(key)) {
                    items.add(
                        VideoLibraryItem(
                            id = "usb:$docUri",
                            title = name,
                            sourceType = "USB",
                            uriOrUrl = docUri.toString(),
                            sizeBytes = size,
                            durationMs = 0L,
                            width = 0,
                            height = 0,
                            mimeType = mime,
                        )
                    )
                }
            }
        }

        // 2. Scan MediaStore Video (covers local flash + system-mounted USB volumes)
        runCatching {
            val cols = arrayOf(
                MediaStore.Video.Media._ID,
                MediaStore.Video.Media.DISPLAY_NAME,
                MediaStore.Video.Media.SIZE,
                MediaStore.Video.Media.DURATION,
                MediaStore.Video.Media.WIDTH,
                MediaStore.Video.Media.HEIGHT,
                MediaStore.Video.Media.MIME_TYPE,
                MediaStore.Video.Media.DATA,
            )
            context.contentResolver.query(
                MediaStore.Video.Media.EXTERNAL_CONTENT_URI,
                cols,
                null,
                null,
                "${MediaStore.Video.Media.DATE_MODIFIED} DESC"
            )?.use { c ->
                var count = 0
                while (c.moveToNext() && count < 200) {
                    val id = c.getLong(0)
                    val name = c.getString(1) ?: "Video_$id"
                    val size = c.getLong(2)
                    val dur = c.getLong(3)
                    val w = c.getInt(4)
                    val h = c.getInt(5)
                    val mime = c.getString(6) ?: "video/mp4"
                    val dataPath = c.getString(7) ?: ""
                    val uri = ContentUris.withAppendedId(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, id)
                    val isUsb = dataPath.contains("/usb", true) || dataPath.contains("/mnt/media_rw", true) ||
                        (dataPath.startsWith("/storage/") && !dataPath.startsWith("/storage/emulated/0"))
                    val key = "${name}_$size"
                    if (seenNames.add(key)) {
                        items.add(
                            VideoLibraryItem(
                                id = "ms:$id",
                                title = name,
                                sourceType = if (isUsb) "USB" else "LOCAL",
                                uriOrUrl = uri.toString(),
                                sizeBytes = size,
                                durationMs = dur,
                                width = w,
                                height = h,
                                mimeType = mime,
                            )
                        )
                        count++
                    }
                }
            }
        }
        items
    }

    suspend fun scanAudio(): List<AudioTrackItem> = withContext(Dispatchers.IO) {
        val items = mutableListOf<AudioTrackItem>()
        val seenKeys = HashSet<String>()

        val usb = usbStorageManager.usbState.value
        if (!usb.safelyDetached && !usb.authorizedTreeUri.isNullOrBlank()) {
            scanSafTree(Uri.parse(usb.authorizedTreeUri), isVideo = false, maxDepth = 4) { docUri, name, size, mime ->
                val key = "${name}_$size"
                if (seenKeys.add(key)) {
                    items.add(
                        AudioTrackItem(
                            id = "usb:$docUri",
                            title = name.substringBeforeLast('.'),
                            artist = "USB Library",
                            album = usb.authorizedTreeLabel ?: "USB Flash Drive",
                            sourceType = "USB",
                            uriOrUrl = docUri.toString(),
                            durationMs = 0L,
                            mimeType = mime,
                        )
                    )
                }
            }
        }

        runCatching {
            val cols = arrayOf(
                MediaStore.Audio.Media._ID,
                MediaStore.Audio.Media.TITLE,
                MediaStore.Audio.Media.ARTIST,
                MediaStore.Audio.Media.ALBUM,
                MediaStore.Audio.Media.DURATION,
                MediaStore.Audio.Media.SIZE,
                MediaStore.Audio.Media.MIME_TYPE,
                MediaStore.Audio.Media.DATA,
            )
            context.contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                cols,
                "${MediaStore.Audio.Media.IS_MUSIC} != 0",
                null,
                "${MediaStore.Audio.Media.TITLE} ASC"
            )?.use { c ->
                var count = 0
                while (c.moveToNext() && count < 400) {
                    val id = c.getLong(0)
                    val title = c.getString(1) ?: "Unknown Track"
                    val artist = c.getString(2)?.takeIf { it != "<unknown>" } ?: "Unknown Artist"
                    val album = c.getString(3)?.takeIf { it != "<unknown>" } ?: "Unknown Album"
                    val dur = c.getLong(4)
                    val size = c.getLong(5)
                    val mime = c.getString(6) ?: "audio/mpeg"
                    val dataPath = c.getString(7) ?: ""
                    val uri = ContentUris.withAppendedId(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, id)
                    val isUsb = dataPath.contains("/usb", true) || dataPath.contains("/mnt/media_rw", true) ||
                        (dataPath.startsWith("/storage/") && !dataPath.startsWith("/storage/emulated/0"))
                    val key = "${title}_$size"
                    if (seenKeys.add(key)) {
                        items.add(
                            AudioTrackItem(
                                id = "ms:$id",
                                title = title,
                                artist = artist,
                                album = album,
                                sourceType = if (isUsb) "USB" else "LOCAL",
                                uriOrUrl = uri.toString(),
                                durationMs = dur,
                                mimeType = mime,
                            )
                        )
                        count++
                    }
                }
            }
        }
        items
    }

    suspend fun loadBoundedThumbnail(uriString: String, isVideo: Boolean): Bitmap? = withContext(Dispatchers.IO) {
        if (settingsStore.current.lowRamMode && !isVideo) return@withContext null
        val key = "${if (isVideo) "vid" else "aud"}_$uriString"
        cacheManager.getBitmap(key)?.let { return@withContext it }

        val mmr = MediaMetadataRetriever()
        return@withContext try {
            val uri = Uri.parse(uriString)
            mmr.setDataSource(context, uri)
            val bmp = if (isVideo) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                    mmr.getScaledFrameAtTime(1_000_000L, MediaMetadataRetriever.OPTION_CLOSEST_SYNC, 240, 135)
                } else {
                    mmr.getFrameAtTime(1_000_000L)?.let { Bitmap.createScaledBitmap(it, 240, 135, true) }
                }
            } else {
                val art = mmr.embeddedPicture ?: return@withContext null
                val opts = BitmapFactory.Options().apply {
                    inPreferredConfig = Bitmap.Config.RGB_565
                    inSampleSize = 2
                }
                BitmapFactory.decodeByteArray(art, 0, art.size, opts)
            }
            if (bmp != null) cacheManager.putBitmap(key, bmp)
            bmp
        } catch (_: Throwable) {
            null
        } finally {
            runCatching { mmr.release() }
        }
    }

    private fun scanSafTree(
        treeUri: Uri,
        isVideo: Boolean,
        maxDepth: Int,
        onFound: (docUri: Uri, name: String, size: Long, mime: String) -> Unit,
    ) {
        val rootDocId = runCatching { DocumentsContract.getTreeDocumentId(treeUri) }.getOrNull() ?: return
        val queue = ArrayDeque<Pair<String, Int>>()
        queue.add(rootDocId to 0)
        var scannedCount = 0

        while (queue.isNotEmpty() && scannedCount < 400) {
            val (parentId, depth) = queue.removeFirst()
            val childrenUri = DocumentsContract.buildChildDocumentsUriUsingTree(treeUri, parentId)
            runCatching {
                context.contentResolver.query(
                    childrenUri,
                    arrayOf(
                        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
                        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
                        DocumentsContract.Document.COLUMN_MIME_TYPE,
                        DocumentsContract.Document.COLUMN_SIZE
                    ),
                    null, null, null
                )?.use { c ->
                    while (c.moveToNext() && scannedCount < 400) {
                        val docId = c.getString(0) ?: continue
                        val name = c.getString(1) ?: continue
                        if (name.startsWith(".") || name == "MasterCloudCache") continue
                        val mime = c.getString(2) ?: ""
                        val size = c.getLong(3)
                        if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
                            if (depth < maxDepth) queue.add(docId to (depth + 1))
                        } else {
                            val ext = name.substringAfterLast('.', "").lowercase()
                            val matches = if (isVideo) {
                                mime.startsWith("video/") || ext in videoExts
                            } else {
                                mime.startsWith("audio/") || ext in audioExts
                            }
                            if (matches) {
                                scannedCount++
                                onFound(
                                    DocumentsContract.buildDocumentUriUsingTree(treeUri, docId),
                                    name,
                                    size,
                                    mime.ifBlank { if (isVideo) "video/*" else "audio/*" }
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
