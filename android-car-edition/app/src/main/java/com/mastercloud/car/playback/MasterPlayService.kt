package com.mastercloud.car.playback

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Intent
import android.content.pm.ServiceInfo
import android.net.Uri
import android.os.Build
import androidx.annotation.OptIn
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.data.MusicHistoryEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

@OptIn(UnstableApi::class)
class MasterPlayService : MediaSessionService() {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var player: ExoPlayer? = null
    private var mediaSession: MediaSession? = null
    private var httpDataSourceFactory: DefaultHttpDataSource.Factory? = null
    private var tickerJob: Job? = null
    private val queueItems = mutableListOf<AudioTrackItem>()

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
        val app = MasterCloudCarApp.from(this)
        val lowRam = app.settingsStore.current.lowRamMode

        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                if (lowRam) 2500 else 5000,
                if (lowRam) 12000 else 25000,
                1000,
                2000
            )
            .setPrioritizeTimeOverSizeThresholds(true)
            .build()

        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("MasterCloudCar/1.0")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(12_000)
            .setReadTimeoutMs(20_000)
        httpDataSourceFactory = httpFactory
        val dataSourceFactory = DefaultDataSource.Factory(this, httpFactory)

        val audioAttrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        val exo = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(dataSourceFactory))
            .setLoadControl(loadControl)
            .setAudioAttributes(audioAttrs, true)
            .setHandleAudioBecomingNoisy(true)
            .build()

        exo.addListener(object : Player.Listener {
            override fun onIsPlayingChanged(isPlaying: Boolean) {
                syncPlayerState()
            }

            override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                syncPlayerState()
                recordCurrentHistory()
            }

            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                PlaybackHub.attachEqualizer(audioSessionId, app.settingsStore.current.playEqPreset)
            }

            override fun onPlayerError(error: PlaybackException) {
                app.crashRecovery.log("WARN", "MasterPlay", "Playback error: ${error.message}")
                if (exo.hasNextMediaItem()) {
                    exo.seekToNextMediaItem()
                    exo.prepare()
                    exo.play()
                }
                syncPlayerState()
            }
        })

        player = exo
        PlaybackHub.attachEqualizer(exo.audioSessionId, app.settingsStore.current.playEqPreset)

        val sessionActivity = PendingIntent.getActivity(
            this,
            1001,
            Intent(this, MainActivity::class.java).putExtra(MainActivity.EXTRA_OPEN_TAB, "play"),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        mediaSession = MediaSession.Builder(this, exo)
            .setSessionActivity(sessionActivity)
            .build()

        startProgressTicker()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        super.onStartCommand(intent, flags, startId)
        promoteToForeground(intent)
        val exo = player ?: return START_NOT_STICKY
        when (intent?.action) {
            ACTION_PLAY_QUEUE -> {
                val tracks = pendingQueueTransfer
                val startIdx = intent.getIntExtra(EXTRA_START_INDEX, 0)
                if (tracks.isNotEmpty()) {
                    loadAndPlayQueue(tracks, startIdx)
                }
            }
            ACTION_TOGGLE -> {
                if (exo.isPlaying) exo.pause() else if (exo.mediaItemCount > 0) exo.play()
            }
            ACTION_NEXT -> {
                if (exo.hasNextMediaItem()) exo.seekToNextMediaItem()
            }
            ACTION_PREV -> {
                if (exo.currentPosition > 3000) exo.seekTo(0) else if (exo.hasPreviousMediaItem()) exo.seekToPreviousMediaItem()
            }
            ACTION_SEEK -> {
                val pos = intent.getLongExtra(EXTRA_POSITION_MS, 0L)
                exo.seekTo(pos.coerceAtLeast(0L))
            }
            ACTION_TOGGLE_SHUFFLE -> {
                exo.shuffleModeEnabled = !exo.shuffleModeEnabled
                syncPlayerState()
            }
            ACTION_CYCLE_REPEAT -> {
                exo.repeatMode = when (exo.repeatMode) {
                    Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
                    Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
                    else -> Player.REPEAT_MODE_OFF
                }
                syncPlayerState()
            }
            ACTION_REMOVE_QUEUE_ITEM -> {
                val idx = intent.getIntExtra(EXTRA_START_INDEX, -1)
                if (idx in queueItems.indices && idx < exo.mediaItemCount) {
                    queueItems.removeAt(idx)
                    exo.removeMediaItem(idx)
                    syncPlayerState()
                }
            }
            ACTION_STOP -> {
                exo.stop()
                exo.clearMediaItems()
                queueItems.clear()
                syncPlayerState()
                ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
        return START_NOT_STICKY
    }

    private fun promoteToForeground(intent: Intent?) {
        val currentIdx = intent?.getIntExtra(EXTRA_START_INDEX, 0) ?: 0
        val trackTitle = pendingQueueTransfer.getOrNull(currentIdx)?.title
            ?: queueItems.getOrNull(player?.currentMediaItemIndex ?: 0)?.title
            ?: "MASTER PLAY"
        val trackArtist = pendingQueueTransfer.getOrNull(currentIdx)?.artist
            ?: queueItems.getOrNull(player?.currentMediaItemIndex ?: 0)?.artist
            ?: "Audio Engine Active"

        val contentPi = PendingIntent.getActivity(
            this,
            1002,
            Intent(this, MainActivity::class.java).putExtra(MainActivity.EXTRA_OPEN_TAB, "play"),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val notification: Notification = NotificationCompat.Builder(this, "master_play_channel")
            .setSmallIcon(R.drawable.ic_nav_play)
            .setContentTitle(trackTitle)
            .setContentText(trackArtist)
            .setContentIntent(contentPi)
            .setOngoing(true)
            .setSilent(true)
            .setCategory(NotificationCompat.CATEGORY_TRANSPORT)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .build()

        runCatching {
            val fgType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            } else {
                0
            }
            ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgType)
        }
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onTaskRemoved(rootIntent: Intent?) {
        val exo = player
        if (exo == null || !exo.playWhenReady || exo.mediaItemCount == 0) {
            stopSelf()
        }
    }

    override fun onDestroy() {
        tickerJob?.cancel()
        PlaybackHub.stopVisualizer()
        PlaybackHub.releaseEqualizer()
        mediaSession?.run {
            player.release()
            release()
        }
        mediaSession = null
        player = null
        serviceScope.cancel()
        super.onDestroy()
    }

    private fun loadAndPlayQueue(tracks: List<AudioTrackItem>, startIndex: Int) {
        val exo = player ?: return
        queueItems.clear()
        queueItems.addAll(tracks)
        val mergedHeaders = mutableMapOf<String, String>()
        tracks.forEach { mergedHeaders.putAll(it.headers) }
        httpDataSourceFactory?.setDefaultRequestProperties(mergedHeaders)

        val mediaItems = tracks.map { t ->
            val meta = MediaMetadata.Builder()
                .setTitle(t.title)
                .setArtist(t.artist)
                .setAlbumTitle(t.album)
                .build()
            MediaItem.Builder()
                .setMediaId(t.id)
                .setUri(Uri.parse(t.uriOrUrl))
                .setMediaMetadata(meta)
                .build()
        }
        val safeIdx = startIndex.coerceIn(0, (mediaItems.size - 1).coerceAtLeast(0))
        exo.setMediaItems(mediaItems, safeIdx, 0L)
        exo.prepare()
        exo.play()
        syncPlayerState()
        recordCurrentHistory()
    }

    private fun startProgressTicker() {
        tickerJob?.cancel()
        tickerJob = serviceScope.launch {
            while (isActive) {
                if (player?.isPlaying == true) {
                    syncPlayerState()
                }
                delay(500L)
            }
        }
    }

    private fun syncPlayerState() {
        val exo = player ?: return
        val idx = exo.currentMediaItemIndex
        val current = queueItems.getOrNull(idx)
        val repeatInt = when (exo.repeatMode) {
            Player.REPEAT_MODE_ALL -> 1
            Player.REPEAT_MODE_ONE -> 2
            else -> 0
        }
        PlaybackHub.update { st ->
            st.copy(
                currentTrack = current,
                isPlaying = exo.isPlaying,
                positionMs = exo.currentPosition.coerceAtLeast(0L),
                durationMs = exo.duration.coerceAtLeast(current?.durationMs ?: 0L),
                shuffleEnabled = exo.shuffleModeEnabled,
                repeatMode = repeatInt,
                queue = queueItems.toList(),
                currentIndex = idx,
            )
        }
    }

    private fun recordCurrentHistory() {
        val exo = player ?: return
        val track = queueItems.getOrNull(exo.currentMediaItemIndex) ?: return
        val app = MasterCloudCarApp.from(this)
        serviceScope.launch(Dispatchers.IO) {
            runCatching {
                app.database.musicDao().insertHistory(
                    MusicHistoryEntity(
                        trackId = track.id,
                        title = track.title,
                        artist = track.artist,
                        sourceType = track.sourceType,
                        uriOrPath = track.uriOrUrl,
                        playedAt = System.currentTimeMillis()
                    )
                )
            }
        }
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            val ch = NotificationChannel(
                "master_play_channel",
                getString(R.string.play_channel_name),
                NotificationManager.IMPORTANCE_LOW
            )
            nm?.createNotificationChannel(ch)
        }
    }

    companion object {
        const val ACTION_PLAY_QUEUE = "com.mastercloud.car.PLAY_QUEUE"
        const val ACTION_TOGGLE = "com.mastercloud.car.PLAY_TOGGLE"
        const val ACTION_NEXT = "com.mastercloud.car.PLAY_NEXT"
        const val ACTION_PREV = "com.mastercloud.car.PLAY_PREV"
        const val ACTION_SEEK = "com.mastercloud.car.PLAY_SEEK"
        const val ACTION_TOGGLE_SHUFFLE = "com.mastercloud.car.TOGGLE_SHUFFLE"
        const val ACTION_CYCLE_REPEAT = "com.mastercloud.car.CYCLE_REPEAT"
        const val ACTION_REMOVE_QUEUE_ITEM = "com.mastercloud.car.REMOVE_QUEUE_ITEM"
        const val ACTION_STOP = "com.mastercloud.car.PLAY_STOP"
        const val EXTRA_START_INDEX = "start_index"
        const val EXTRA_POSITION_MS = "position_ms"
        private const val NOTIFICATION_ID = 1001

        @Volatile
        private var pendingQueueTransfer: List<AudioTrackItem> = emptyList()

        fun playQueue(context: android.content.Context, tracks: List<AudioTrackItem>, startIndex: Int) {
            pendingQueueTransfer = tracks.toList()
            val intent = Intent(context, MasterPlayService::class.java).apply {
                action = ACTION_PLAY_QUEUE
                putExtra(EXTRA_START_INDEX, startIndex)
            }
            ContextCompat.startForegroundService(context, intent)
        }
    }
}
