package com.mastercloud.car.core.work

import android.content.Context
import android.net.Uri
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.CoroutineWorker
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import androidx.work.workDataOf
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.api.CloudFile
import com.mastercloud.car.core.cache.CacheBucket
import com.mastercloud.car.core.data.OfflineFileEntity
import com.mastercloud.car.core.data.TransferJobEntity
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.TimeUnit

class TransferWorker(
    appContext: Context,
    params: WorkerParameters,
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val jobId = inputData.getString(KEY_JOB_ID) ?: return Result.failure()
        val app = MasterCloudCarApp.from(applicationContext)
        val dao = app.database.transferDao()
        val job = dao.getById(jobId) ?: return Result.failure()

        if (job.status == "CANCELLED") return Result.success()
        if (app.settingsStore.current.offlineMode) {
            dao.upsert(job.copy(status = "PAUSED", errorMessage = "Offline Mode active", updatedAt = System.currentTimeMillis()))
            return Result.retry()
        }

        dao.upsert(job.copy(status = "RUNNING", attempts = job.attempts + 1, errorMessage = null, updatedAt = System.currentTimeMillis()))

        return when (job.direction) {
            "UPLOAD" -> handleUpload(app, job)
            "DOWNLOAD", "OFFLINE_CACHE" -> handleDownload(app, job)
            else -> Result.failure()
        }
    }

    private suspend fun handleUpload(app: MasterCloudCarApp, job: TransferJobEntity): Result {
        val dao = app.database.transferDao()
        val uri = Uri.parse(job.localUriOrPath)
        val res = app.supabaseClient.uploadStreamToDrive(
            fileName = job.fileName,
            mimeType = job.mimeType,
            sizeBytes = job.totalBytes,
            parentFolderId = job.parentFolderId,
            openStream = {
                if (job.localUriOrPath.startsWith("content://")) {
                    applicationContext.contentResolver.openInputStream(uri)
                } else {
                    File(job.localUriOrPath).takeIf { it.exists() }?.inputStream()
                }
            },
            onProgress = { sent ->
                // Periodic lightweight progress update in Room every ~256 KB
                if (sent == job.totalBytes || sent % (256 * 1024) < 32 * 1024) {
                    val updated = job.copy(bytesTransferred = sent, status = "RUNNING", updatedAt = System.currentTimeMillis())
                    kotlinx.coroutines.runBlocking { dao.upsert(updated) }
                }
            }
        )

        return when (res) {
            is ApiResult.Ok -> {
                dao.upsert(
                    job.copy(
                        remoteFileId = res.value.id,
                        storagePath = res.value.storagePath,
                        bytesTransferred = job.totalBytes,
                        status = "COMPLETED",
                        errorMessage = null,
                        updatedAt = System.currentTimeMillis()
                    )
                )
                app.crashRecovery.log("INFO", "DriveUpload", "Uploaded ${job.fileName}")
                Result.success()
            }
            is ApiResult.Err -> {
                val transient = res.code == -1 || res.code >= 500 || res.code == 408 || res.code == 429
                dao.upsert(
                    job.copy(
                        status = if (transient && runAttemptCount < 3) "PAUSED" else "FAILED",
                        errorMessage = res.message,
                        updatedAt = System.currentTimeMillis()
                    )
                )
                app.crashRecovery.log("WARN", "DriveUpload", "Upload error for ${job.fileName}: ${res.message}")
                if (transient && runAttemptCount < 3) Result.retry() else Result.failure()
            }
        }
    }

    private suspend fun handleDownload(app: MasterCloudCarApp, job: TransferJobEntity): Result {
        val dao = app.database.transferDao()
        val cloudFile = CloudFile(
            id = job.remoteFileId ?: job.id,
            name = job.fileName,
            parentFolderId = job.parentFolderId,
            storagePath = job.storagePath ?: return Result.failure(),
            mimeType = job.mimeType,
            sizeBytes = job.totalBytes,
            extension = job.fileName.substringAfterLast('.', ""),
            isStarred = false,
            createdAt = null,
            updatedAt = null,
        )

        val resolved = app.supabaseClient.resolvePlayableStreamUrl(cloudFile)
        if (resolved == null) {
            dao.upsert(job.copy(status = "FAILED", errorMessage = "Unable to resolve cloud download URL", updatedAt = System.currentTimeMillis()))
            return Result.failure()
        }

        val (url, headers) = resolved
        val stagingFile = File(app.cacheManager.getBucketDir(CacheBucket.DOWNLOAD_STAGING), "${job.id}.part")
        val existingBytes = if (stagingFile.exists()) stagingFile.length() else 0L

        return try {
            val reqBuilder = Request.Builder().url(url).get()
            headers.forEach { (k, v) -> reqBuilder.header(k, v) }
            if (existingBytes > 0L) {
                reqBuilder.header("Range", "bytes=$existingBytes-")
            }

            app.supabaseClient.http.newCall(reqBuilder.build()).execute().use { resp ->
                if (!resp.isSuccessful && resp.code != 206) {
                    dao.upsert(job.copy(status = "FAILED", errorMessage = "HTTP ${resp.code}", updatedAt = System.currentTimeMillis()))
                    return if (resp.code >= 500) Result.retry() else Result.failure()
                }
                val append = resp.code == 206 && existingBytes > 0L
                val body = resp.body ?: throw IllegalStateException("Empty response body")
                val expectedTotal = if (append) {
                    existingBytes + body.contentLength().coerceAtLeast(0L)
                } else {
                    body.contentLength().takeIf { it > 0 } ?: job.totalBytes
                }

                var written = if (append) existingBytes else 0L
                FileOutputStream(stagingFile, append).use { fos ->
                    body.byteStream().use { input ->
                        val buf = ByteArray(32 * 1024)
                        var lastUiFlush = 0L
                        while (true) {
                            if (isStopped) {
                                dao.upsert(job.copy(bytesTransferred = written, status = "PAUSED", updatedAt = System.currentTimeMillis()))
                                return Result.retry()
                            }
                            val read = input.read(buf)
                            if (read <= 0) break
                            fos.write(buf, 0, read)
                            written += read
                            val now = System.currentTimeMillis()
                            if (now - lastUiFlush > 600) {
                                lastUiFlush = now
                                dao.upsert(
                                    job.copy(
                                        bytesTransferred = written,
                                        totalBytes = maxOf(expectedTotal, written),
                                        status = "RUNNING",
                                        updatedAt = now
                                    )
                                )
                            }
                        }
                    }
                }

                // Move completed file into Offline Content Cache (USB if available, else bounded internal)
                val (finalPath, onUsb) = app.cacheManager.writeToCache(
                    bucket = CacheBucket.OFFLINE_DRIVE,
                    safeFileName = job.fileName,
                    mimeType = job.mimeType
                ) { out ->
                    stagingFile.inputStream().use { it.copyTo(out) }
                }
                stagingFile.delete()

                app.database.offlineFileDao().upsert(
                    OfflineFileEntity(
                        remoteId = cloudFile.id,
                        name = job.fileName,
                        mimeType = job.mimeType,
                        sizeBytes = written,
                        localCachePath = finalPath,
                        cachedOnUsb = onUsb,
                        cachedAt = System.currentTimeMillis()
                    )
                )
                dao.upsert(
                    job.copy(
                        localUriOrPath = finalPath,
                        bytesTransferred = written,
                        totalBytes = written,
                        status = "COMPLETED",
                        errorMessage = null,
                        updatedAt = System.currentTimeMillis()
                    )
                )
                app.crashRecovery.log("INFO", "DriveDownload", "Cached ${job.fileName} (${if (onUsb) "USB" else "Internal"})")
                Result.success()
            }
        } catch (t: Throwable) {
            val saved = if (stagingFile.exists()) stagingFile.length() else existingBytes
            dao.upsert(
                job.copy(
                    bytesTransferred = saved,
                    status = if (runAttemptCount < 3) "PAUSED" else "FAILED",
                    errorMessage = t.message ?: "Download interrupted",
                    updatedAt = System.currentTimeMillis()
                )
            )
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }

    companion object {
        private const val KEY_JOB_ID = "transfer_job_id"

        fun enqueue(context: Context, jobId: String) {
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(NetworkType.CONNECTED)
                .build()
            val req = OneTimeWorkRequestBuilder<TransferWorker>()
                .setConstraints(constraints)
                .setInputData(workDataOf(KEY_JOB_ID to jobId))
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .build()
            WorkManager.getInstance(context.applicationContext)
                .enqueueUniqueWork("transfer_$jobId", ExistingWorkPolicy.KEEP, req)
        }
    }
}
