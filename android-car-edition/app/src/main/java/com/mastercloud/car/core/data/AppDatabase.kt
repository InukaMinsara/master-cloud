package com.mastercloud.car.core.data

import android.content.Context
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Entity
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.PrimaryKey
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import kotlinx.coroutines.flow.Flow

@Entity(tableName = "watch_history")
data class WatchHistoryEntity(
    @PrimaryKey val mediaKey: String,
    val title: String,
    val sourceType: String, // USB, CLOUD, LOCAL
    val uriOrPath: String,
    val positionMs: Long,
    val durationMs: Long,
    val lastWatchedAt: Long,
)

@Entity(tableName = "music_playlists")
data class MusicPlaylistEntity(
    @PrimaryKey val id: String,
    val name: String,
    val trackIdsJson: String,
    val updatedAt: Long,
)

@Entity(tableName = "music_favorites")
data class MusicFavoriteEntity(
    @PrimaryKey val trackId: String,
    val title: String,
    val artist: String,
    val album: String,
    val sourceType: String,
    val uriOrPath: String,
    val durationMs: Long,
    val addedAt: Long,
)

@Entity(tableName = "music_history")
data class MusicHistoryEntity(
    @PrimaryKey(autoGenerate = true) val rowId: Long = 0,
    val trackId: String,
    val title: String,
    val artist: String,
    val sourceType: String,
    val uriOrPath: String,
    val playedAt: Long,
)

@Entity(tableName = "transfer_jobs")
data class TransferJobEntity(
    @PrimaryKey val id: String,
    val direction: String, // UPLOAD, DOWNLOAD, OFFLINE_CACHE
    val fileName: String,
    val remoteFileId: String?,
    val storagePath: String?,
    val parentFolderId: String?,
    val localUriOrPath: String,
    val mimeType: String,
    val bytesTransferred: Long,
    val totalBytes: Long,
    val status: String, // QUEUED, RUNNING, PAUSED, COMPLETED, FAILED, CANCELLED
    val errorMessage: String?,
    val attempts: Int,
    val createdAt: Long,
    val updatedAt: Long,
)

@Entity(tableName = "ai_conversations")
data class AiConversationEntity(
    @PrimaryKey val id: String,
    val title: String,
    val modelId: String,
    val createdAt: Long,
    val updatedAt: Long,
)

@Entity(tableName = "ai_messages")
data class AiMessageEntity(
    @PrimaryKey val id: String,
    val conversationId: String,
    val role: String, // user, assistant, system
    val content: String,
    val modelUsed: String?,
    val latencyMs: Long,
    val timestamp: Long,
)

@Entity(tableName = "gpu_jobs")
data class GpuJobEntity(
    @PrimaryKey val id: String,
    val remoteJobId: String?,
    val jobType: String,
    val fileName: String,
    val status: String, // QUEUED, RUNNING, COMPLETED, FAILED, CANCELLED
    val progressPct: Int,
    val gpuUsed: String?,
    val outputUrl: String?,
    val localOutputPath: String?,
    val errorMessage: String?,
    val createdAt: Long,
    val updatedAt: Long,
)

@Entity(tableName = "offline_files")
data class OfflineFileEntity(
    @PrimaryKey val remoteId: String,
    val name: String,
    val mimeType: String,
    val sizeBytes: Long,
    val localCachePath: String,
    val cachedOnUsb: Boolean,
    val cachedAt: Long,
)

@Entity(tableName = "diagnostic_logs")
data class DiagnosticLogEntity(
    @PrimaryKey(autoGenerate = true) val id: Long = 0,
    val level: String, // INFO, WARN, ERROR
    val tag: String,
    val message: String,
    val timestamp: Long,
)

@Dao
interface WatchHistoryDao {
    @Query("SELECT * FROM watch_history ORDER BY lastWatchedAt DESC LIMIT 30")
    fun observeRecent(): Flow<List<WatchHistoryEntity>>

    @Query("SELECT * FROM watch_history WHERE mediaKey = :key LIMIT 1")
    suspend fun getByKey(key: String): WatchHistoryEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(item: WatchHistoryEntity)
}

@Dao
interface MusicDao {
    @Query("SELECT * FROM music_favorites ORDER BY addedAt DESC")
    fun observeFavorites(): Flow<List<MusicFavoriteEntity>>

    @Query("SELECT EXISTS(SELECT 1 FROM music_favorites WHERE trackId = :trackId)")
    suspend fun isFavorite(trackId: String): Boolean

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun addFavorite(item: MusicFavoriteEntity)

    @Query("DELETE FROM music_favorites WHERE trackId = :trackId")
    suspend fun removeFavorite(trackId: String)

    @Query("SELECT * FROM music_playlists ORDER BY updatedAt DESC")
    fun observePlaylists(): Flow<List<MusicPlaylistEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPlaylist(playlist: MusicPlaylistEntity)

    @Query("DELETE FROM music_playlists WHERE id = :id")
    suspend fun deletePlaylist(id: String)

    @Query("SELECT * FROM music_history ORDER BY playedAt DESC LIMIT 40")
    fun observeHistory(): Flow<List<MusicHistoryEntity>>

    @Insert
    suspend fun insertHistory(item: MusicHistoryEntity)
}

@Dao
interface TransferDao {
    @Query("SELECT * FROM transfer_jobs ORDER BY updatedAt DESC LIMIT 50")
    fun observeAll(): Flow<List<TransferJobEntity>>

    @Query("SELECT * FROM transfer_jobs WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): TransferJobEntity?

    @Query("SELECT * FROM transfer_jobs WHERE status IN ('QUEUED', 'RUNNING', 'PAUSED', 'FAILED') ORDER BY createdAt ASC")
    suspend fun getPendingOrRecoverable(): List<TransferJobEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(job: TransferJobEntity)

    @Query("DELETE FROM transfer_jobs WHERE status IN ('COMPLETED', 'CANCELLED')")
    suspend fun clearFinished()
}

@Dao
interface AiDao {
    @Query("SELECT * FROM ai_conversations ORDER BY updatedAt DESC LIMIT 30")
    fun observeConversations(): Flow<List<AiConversationEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertConversation(conv: AiConversationEntity)

    @Query("DELETE FROM ai_conversations WHERE id = :id")
    suspend fun deleteConversation(id: String)

    @Query("SELECT * FROM ai_messages WHERE conversationId = :convId ORDER BY timestamp ASC")
    fun observeMessages(convId: String): Flow<List<AiMessageEntity>>

    @Query("SELECT * FROM ai_messages WHERE conversationId = :convId ORDER BY timestamp ASC")
    suspend fun getMessagesOnce(convId: String): List<AiMessageEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertMessage(msg: AiMessageEntity)

    @Query("DELETE FROM ai_messages WHERE conversationId = :convId")
    suspend fun deleteMessagesForConversation(convId: String)
}

@Dao
interface GpuJobDao {
    @Query("SELECT * FROM gpu_jobs ORDER BY updatedAt DESC LIMIT 30")
    fun observeJobs(): Flow<List<GpuJobEntity>>

    @Query("SELECT * FROM gpu_jobs WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): GpuJobEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(job: GpuJobEntity)
}

@Dao
interface OfflineFileDao {
    @Query("SELECT * FROM offline_files ORDER BY cachedAt DESC")
    fun observeAll(): Flow<List<OfflineFileEntity>>

    @Query("SELECT * FROM offline_files WHERE remoteId = :remoteId LIMIT 1")
    suspend fun getByRemoteId(remoteId: String): OfflineFileEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(file: OfflineFileEntity)

    @Query("DELETE FROM offline_files WHERE remoteId = :remoteId")
    suspend fun deleteByRemoteId(remoteId: String)
}

@Dao
interface DiagnosticLogDao {
    @Query("SELECT * FROM diagnostic_logs ORDER BY id DESC LIMIT 150")
    fun observeLatest(): Flow<List<DiagnosticLogEntity>>

    @Query("SELECT * FROM diagnostic_logs ORDER BY id DESC LIMIT 150")
    suspend fun getLatestOnce(): List<DiagnosticLogEntity>

    @Insert
    suspend fun insert(entry: DiagnosticLogEntity)

    @Query("DELETE FROM diagnostic_logs WHERE id NOT IN (SELECT id FROM diagnostic_logs ORDER BY id DESC LIMIT 400)")
    suspend fun pruneOld()

    @Query("DELETE FROM diagnostic_logs")
    suspend fun clearAll()
}

@Database(
    entities = [
        WatchHistoryEntity::class,
        MusicPlaylistEntity::class,
        MusicFavoriteEntity::class,
        MusicHistoryEntity::class,
        TransferJobEntity::class,
        AiConversationEntity::class,
        AiMessageEntity::class,
        GpuJobEntity::class,
        OfflineFileEntity::class,
        DiagnosticLogEntity::class,
    ],
    version = 1,
    exportSchema = true
)
abstract class AppDatabase : RoomDatabase() {
    abstract fun watchHistoryDao(): WatchHistoryDao
    abstract fun musicDao(): MusicDao
    abstract fun transferDao(): TransferDao
    abstract fun aiDao(): AiDao
    abstract fun gpuJobDao(): GpuJobDao
    abstract fun offlineFileDao(): OfflineFileDao
    abstract fun diagnosticLogDao(): DiagnosticLogDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "master_cloud_car.db"
                ).fallbackToDestructiveMigration(true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
