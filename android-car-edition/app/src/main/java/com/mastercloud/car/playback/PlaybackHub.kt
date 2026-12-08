package com.mastercloud.car.playback

import android.content.Context
import android.media.audiofx.Equalizer
import android.media.audiofx.Visualizer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class AudioTrackItem(
    val id: String,
    val title: String,
    val artist: String,
    val album: String,
    val sourceType: String, // LOCAL, USB, DRIVE, ONLINE
    val uriOrUrl: String,
    val durationMs: Long,
    val mimeType: String = "audio/*",
    val headers: Map<String, String> = emptyMap(),
)

data class EqBandInfo(
    val bandIndex: Short,
    val centerFreqHz: Int,
    val minLevelMb: Short,
    val maxLevelMb: Short,
    val currentLevelMb: Short,
)

data class NowPlayingState(
    val currentTrack: AudioTrackItem? = null,
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffleEnabled: Boolean = false,
    val repeatMode: Int = 0, // 0=off, 1=all, 2=one
    val queue: List<AudioTrackItem> = emptyList(),
    val currentIndex: Int = -1,
    val eqSupported: Boolean = false,
    val eqPresetNames: List<String> = emptyList(),
    val eqCurrentPreset: Int = 0,
    val eqBands: List<EqBandInfo> = emptyList(),
    val activeVideoTitle: String? = null,
    val activeVideoPlaying: Boolean = false,
)

/**
 * Lightweight shared media state bus used by the Control Center mini-bar,
 * MASTER PLAY background service, and MASTER PLAYER video module.
 */
object PlaybackHub {
    private val _state = MutableStateFlow(NowPlayingState())
    val state: StateFlow<NowPlayingState> = _state.asStateFlow()

    private val _waveformBytes = MutableStateFlow(ByteArray(0))
    val waveformBytes: StateFlow<ByteArray> = _waveformBytes.asStateFlow()

    @Volatile
    var activeAudioSessionId: Int = 0
        internal set

    @Volatile
    private var equalizer: Equalizer? = null

    @Volatile
    private var visualizer: Visualizer? = null

    internal fun update(transform: (NowPlayingState) -> NowPlayingState) {
        _state.value = transform(_state.value)
    }

    fun updateActiveVideo(title: String?, playing: Boolean) {
        _state.value = _state.value.copy(
            activeVideoTitle = title,
            activeVideoPlaying = playing
        )
    }

    @Synchronized
    fun attachEqualizer(audioSessionId: Int, initialPreset: Int) {
        if (audioSessionId <= 0) return
        if (activeAudioSessionId == audioSessionId && equalizer != null) return
        releaseEqualizer()
        activeAudioSessionId = audioSessionId
        try {
            val eq = Equalizer(0, audioSessionId).apply { enabled = true }
            equalizer = eq
            val presetCount = eq.numberOfPresets.toInt().coerceAtLeast(0)
            val presetNames = (0 until presetCount).map { eq.getPresetName(it.toShort()) }
            if (initialPreset in 0 until presetCount) {
                runCatching { eq.usePreset(initialPreset.toShort()) }
            }
            refreshEqBandsSnapshot(eq, presetNames, initialPreset.coerceIn(0, (presetCount - 1).coerceAtLeast(0)))
        } catch (_: Throwable) {
            equalizer = null
            _state.value = _state.value.copy(
                eqSupported = false,
                eqPresetNames = emptyList(),
                eqBands = emptyList()
            )
        }
    }

    @Synchronized
    fun selectEqPreset(presetIndex: Int): Boolean {
        val eq = equalizer ?: return false
        return try {
            val count = eq.numberOfPresets.toInt()
            if (presetIndex !in 0 until count) return false
            eq.usePreset(presetIndex.toShort())
            val names = (0 until count).map { eq.getPresetName(it.toShort()) }
            refreshEqBandsSnapshot(eq, names, presetIndex)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @Synchronized
    fun setEqBandLevel(bandIndex: Short, levelMb: Short) {
        val eq = equalizer ?: return
        try {
            eq.setBandLevel(bandIndex, levelMb)
            val count = eq.numberOfPresets.toInt()
            val names = (0 until count).map { eq.getPresetName(it.toShort()) }
            refreshEqBandsSnapshot(eq, names, _state.value.eqCurrentPreset)
        } catch (_: Throwable) {
        }
    }

    private fun refreshEqBandsSnapshot(eq: Equalizer, names: List<String>, presetIdx: Int) {
        val numBands = eq.numberOfBands.toInt().coerceAtMost(8)
        val range = eq.bandLevelRange
        val bands = (0 until numBands).map { i ->
            val idx = i.toShort()
            EqBandInfo(
                bandIndex = idx,
                centerFreqHz = eq.getCenterFreq(idx) / 1000,
                minLevelMb = range[0],
                maxLevelMb = range[1],
                currentLevelMb = eq.getBandLevel(idx),
            )
        }
        _state.value = _state.value.copy(
            eqSupported = true,
            eqPresetNames = names,
            eqCurrentPreset = presetIdx,
            eqBands = bands,
        )
    }

    @Synchronized
    fun startVisualizer(audioSessionId: Int, lowRamMode: Boolean): Boolean {
        stopVisualizer()
        if (lowRamMode || audioSessionId <= 0) return false
        return try {
            val vis = Visualizer(audioSessionId).apply {
                captureSize = Visualizer.getCaptureSizeRange()[0].coerceAtLeast(128)
                setDataCaptureListener(object : Visualizer.OnDataCaptureListener {
                    override fun onWaveFormDataCapture(v: Visualizer?, waveform: ByteArray?, samplingRate: Int) {
                        if (waveform != null) {
                            _waveformBytes.value = waveform.copyOf()
                        }
                    }

                    override fun onFftDataCapture(v: Visualizer?, fft: ByteArray?, samplingRate: Int) {}
                }, Visualizer.getMaxCaptureRate() / 2, true, false)
                enabled = true
            }
            visualizer = vis
            true
        } catch (_: Throwable) {
            visualizer = null
            false
        }
    }

    @Synchronized
    fun stopVisualizer() {
        try {
            visualizer?.enabled = false
            visualizer?.release()
        } catch (_: Throwable) {
        }
        visualizer = null
        _waveformBytes.value = ByteArray(0)
    }

    @Synchronized
    fun releaseEqualizer() {
        try {
            equalizer?.release()
        } catch (_: Throwable) {
        }
        equalizer = null
    }

    fun togglePlaybackIntent(context: Context) {
        val intent = android.content.Intent(context, MasterPlayService::class.java).apply {
            action = MasterPlayService.ACTION_TOGGLE
        }
        androidx.core.content.ContextCompat.startForegroundService(context, intent)
    }

    fun nextTrackIntent(context: Context) {
        val intent = android.content.Intent(context, MasterPlayService::class.java).apply {
            action = MasterPlayService.ACTION_NEXT
        }
        androidx.core.content.ContextCompat.startForegroundService(context, intent)
    }

    fun prevTrackIntent(context: Context) {
        val intent = android.content.Intent(context, MasterPlayService::class.java).apply {
            action = MasterPlayService.ACTION_PREV
        }
        androidx.core.content.ContextCompat.startForegroundService(context, intent)
    }
}
