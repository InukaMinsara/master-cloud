package com.mastercloud.car.ui.player

import android.content.Context
import android.content.pm.PackageManager
import android.media.audiofx.LoudnessEnhancer
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.EditText
import android.widget.ImageView
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.annotation.OptIn
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.VideoSize
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.mediacodec.MediaCodecInfo
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import org.json.JSONArray
import org.json.JSONObject
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.data.WatchHistoryEntity
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentMasterPlayerBinding
import com.mastercloud.car.playback.MediaScannerRepository
import com.mastercloud.car.playback.PlaybackHub
import com.mastercloud.car.playback.VideoLibraryItem
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

@OptIn(UnstableApi::class)
class MasterPlayerFragment : Fragment() {

    private var _binding: FragmentMasterPlayerBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private lateinit var scanner: MediaScannerRepository
    private lateinit var adapter: VideoListAdapter

    private var player: ExoPlayer? = null
    private var currentUriOrUrl: String? = null
    private var currentTitle: String = ""
    private var currentSourceType: String = "USB"
    private var currentHeaders: Map<String, String> = emptyMap()
    private var externalSubtitleUri: Uri? = null

    private var isFullscreen = false
    private var preferSoftwareDecoder = false
    private var playbackSpeed = 1.0f
    private var maxHeightConstraint = 600 // Default tuned for 1024x600 head unit
    private var activeTab = 0 // 0=USB/Local, 1=Drive, 2=History
    private var progressSaveJob: Job? = null

    // Original MASTER CLOUD Player Pro state
    private var currentVideoList: List<VideoLibraryItem> = emptyList()
    private var currentVideoIndex: Int = -1
    private var loopPointAMs: Long = -1L
    private var loopPointBMs: Long = -1L
    private var resizeModeIdx = 0 // 0=Fit, 1=Fill, 2=Zoom, 3=FixedWidth
    private var qualityBoostPreset = 0 // 0=Std, 1=SD->HD, 2=Vivid/Dialog, 3=Night Drive, 4=Night Glare 50%
    private var loudnessEnhancer: LoudnessEnhancer? = null
    private var isScreenLocked = false

    private val videoPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            val name = resolveDisplayName(uri)
            playMedia(uri.toString(), name, "USB", emptyMap(), 0, 0)
        }
    }

    private val subtitlePicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            externalSubtitleUri = uri
            val cur = currentUriOrUrl
            if (cur != null) {
                val pos = player?.currentPosition ?: 0L
                playMedia(cur, currentTitle, currentSourceType, currentHeaders, 0, 0, resumeOverrideMs = pos)
                Toast.makeText(requireContext(), "Loaded external subtitle track.", Toast.LENGTH_SHORT).show()
            }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        arguments?.let { args ->
            currentUriOrUrl = args.getString(ARG_URI)
            currentTitle = args.getString(ARG_TITLE).orEmpty()
            currentSourceType = args.getString(ARG_SOURCE) ?: "CLOUD"
            val hdrKeys = args.getStringArray(ARG_HDR_KEYS)
            val hdrVals = args.getStringArray(ARG_HDR_VALS)
            if (hdrKeys != null && hdrVals != null) {
                currentHeaders = hdrKeys.zip(hdrVals).toMap()
            }
        }
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterPlayerBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        scanner = MediaScannerRepository(requireContext(), app.settingsStore, app.usbStorageManager, app.cacheManager)
        maxHeightConstraint = app.settingsStore.current.playerMaxHeightPx

        adapter = VideoListAdapter(
            scanner = scanner,
            onLoadThumb = { item, img ->
                viewLifecycleOwner.lifecycleScope.launch {
                    val bmp = scanner.loadBoundedThumbnail(item.uriOrUrl, isVideo = true)
                    if (bmp != null && img.tag == item.id) {
                        img.setImageBitmap(bmp)
                    }
                }
            },
            onClick = { item -> handleVideoItemSelected(item) }
        )
        binding.rvVideoList.layoutManager = LinearLayoutManager(requireContext())
        binding.rvVideoList.setHasFixedSize(true)
        binding.rvVideoList.setItemViewCacheSize(12)
        binding.rvVideoList.adapter = adapter

        setupControls()
        initPlayer()
        loadActiveVideoTab()

        val initial = currentUriOrUrl
        if (!initial.isNullOrBlank()) {
            playMedia(initial, currentTitle.ifBlank { "Cloud Video" }, currentSourceType, currentHeaders, 0, 0)
        }
    }

    private fun setupControls() {
        binding.btnPlayerPickFile.setOnClickListener {
            videoPicker.launch(arrayOf("video/*", "*/*"))
        }

        binding.btnPlayerPrevVideo.setOnClickListener {
            if (currentVideoList.isNotEmpty() && currentVideoIndex > 0) {
                currentVideoIndex--
                handleVideoItemSelected(currentVideoList[currentVideoIndex])
            } else {
                player?.seekTo(0L)
            }
        }

        binding.btnPlayerNextVideo.setOnClickListener {
            if (currentVideoList.isNotEmpty() && currentVideoIndex in 0 until currentVideoList.lastIndex) {
                currentVideoIndex++
                handleVideoItemSelected(currentVideoList[currentVideoIndex])
            } else {
                Toast.makeText(requireContext(), "End of video queue.", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnPlayerRew10.setOnClickListener {
            val exo = player ?: return@setOnClickListener
            exo.seekTo((exo.currentPosition - 10_000L).coerceAtLeast(0L))
        }

        binding.btnPlayerFwd10.setOnClickListener {
            val exo = player ?: return@setOnClickListener
            val target = exo.currentPosition + 10_000L
            exo.seekTo(if (exo.duration > 0) target.coerceAtMost(exo.duration) else target)
        }

        binding.btnPlayerQualityBoost.setOnClickListener {
            val options = arrayOf(
                "Standard (Balanced Car Display)",
                "SD → HD Clarity + Loudness (+4 dB)",
                "HD → FHD Vivid + Dialog Boost (+7 dB)",
                "Night Drive Dimmer (30% Glare Reduction)",
                "Deep Night Dimmer (55% Glare Reduction)",
                "Offload to MASTER GPU (1024x600 Upscale/Enhance)"
            )
            AlertDialog.Builder(requireContext())
                .setTitle("MASTER Quality Boost & Night Shield")
                .setItems(options) { _, which ->
                    if (which == 5) {
                        (activity as? MainActivity)?.navigateTo(MainActivity.TAB_GPU)
                        return@setItems
                    }
                    qualityBoostPreset = which
                    applyQualityBoostPreset()
                }
                .show()
        }

        binding.btnPlayerAbLoop.setOnClickListener {
            val exo = player ?: return@setOnClickListener
            when {
                loopPointAMs < 0L -> {
                    loopPointAMs = exo.currentPosition.coerceAtLeast(0L)
                    loopPointBMs = -1L
                    binding.btnPlayerAbLoop.text = "A:${Formatters.formatDurationMs(loopPointAMs)}"
                    binding.txtVideoAbBadge.visibility = View.VISIBLE
                    binding.txtVideoAbBadge.text = "A=${Formatters.formatDurationMs(loopPointAMs)} (Tap B)"
                }
                loopPointBMs < 0L -> {
                    val pos = exo.currentPosition
                    if (pos <= loopPointAMs + 500L) {
                        Toast.makeText(requireContext(), "Advance further before setting Point B.", Toast.LENGTH_SHORT).show()
                        return@setOnClickListener
                    }
                    loopPointBMs = pos
                    binding.btnPlayerAbLoop.text = "A-B: ON"
                    binding.txtVideoAbBadge.visibility = View.VISIBLE
                    binding.txtVideoAbBadge.text = "LOOP ${Formatters.formatDurationMs(loopPointAMs)} → ${Formatters.formatDurationMs(loopPointBMs)}"
                    exo.seekTo(loopPointAMs)
                }
                else -> {
                    clearAbLoop()
                }
            }
        }

        binding.btnPlayerBookmark.setOnClickListener {
            showBookmarksDialog()
        }

        binding.btnPlayerAspect.setOnClickListener {
            resizeModeIdx = (resizeModeIdx + 1) % 4
            val (mode, label) = when (resizeModeIdx) {
                1 -> AspectRatioFrameLayout.RESIZE_MODE_FILL to "Aspect: Fill"
                2 -> AspectRatioFrameLayout.RESIZE_MODE_ZOOM to "Aspect: Zoom"
                3 -> AspectRatioFrameLayout.RESIZE_MODE_FIXED_WIDTH to "Aspect: Wide"
                else -> AspectRatioFrameLayout.RESIZE_MODE_FIT to "Aspect: Fit"
            }
            binding.exoPlayerView.resizeMode = mode
            binding.btnPlayerAspect.text = label
        }

        binding.btnPlayerStats.setOnClickListener {
            showMediaInspectorDialog()
        }

        binding.btnPlayerLock.setOnClickListener {
            setScreenLocked(true)
        }

        binding.btnVideoUnlockOverlay.setOnClickListener {
            setScreenLocked(false)
        }

        binding.btnPlayerQuality.text = if (maxHeightConstraint >= 2160) "Auto" else "${maxHeightConstraint}p Cap"
        binding.btnPlayerQuality.setOnClickListener {
            val labels = arrayOf("360p (Low-Data / Low-RAM)", "480p", "600p (1024x600 Head Unit)", "720p", "1080p", "Unrestricted Auto")
            val vals = intArrayOf(360, 480, 600, 720, 1080, 2160)
            AlertDialog.Builder(requireContext())
                .setTitle("Resolution & Bitrate Cap")
                .setItems(labels) { _, idx ->
                    maxHeightConstraint = vals[idx]
                    app.settingsStore.update { it.copy(playerMaxHeightPx = maxHeightConstraint) }
                    binding.btnPlayerQuality.text = if (maxHeightConstraint >= 2160) "Auto" else "${maxHeightConstraint}p Cap"
                    applyTrackLimits()
                }
                .show()
        }

        binding.btnPlayerDecoder.setOnClickListener {
            preferSoftwareDecoder = !preferSoftwareDecoder
            binding.btnPlayerDecoder.text = if (preferSoftwareDecoder) "SW Safe" else "HW+SW"
            val cur = currentUriOrUrl
            val pos = player?.currentPosition ?: 0L
            releasePlayer()
            initPlayer()
            if (!cur.isNullOrBlank()) {
                playMedia(cur, currentTitle, currentSourceType, currentHeaders, 0, 0, resumeOverrideMs = pos)
            }
        }

        binding.btnPlayerSpeed.setOnClickListener {
            val speeds = floatArrayOf(0.25f, 0.5f, 0.75f, 1.0f, 1.25f, 1.5f, 1.75f, 2.0f, 3.0f)
            val labels = speeds.map { "${it}x" }.toTypedArray()
            AlertDialog.Builder(requireContext())
                .setTitle("Playback Speed")
                .setItems(labels) { _, idx ->
                    playbackSpeed = speeds[idx]
                    binding.btnPlayerSpeed.text = "${playbackSpeed}x"
                    player?.setPlaybackSpeed(playbackSpeed)
                }
                .show()
        }

        binding.btnPlayerAudioTrack.setOnClickListener { showTrackSelectionDialog(C.TRACK_TYPE_AUDIO, "Audio Track") }
        binding.btnPlayerSubtitle.setOnClickListener {
            AlertDialog.Builder(requireContext())
                .setTitle("Subtitles")
                .setItems(arrayOf("Select Embedded Subtitle Track", "Load External .SRT / .VTT File", "Disable Subtitles")) { _, which ->
                    when (which) {
                        0 -> showTrackSelectionDialog(C.TRACK_TYPE_TEXT, "Subtitle Track")
                        1 -> subtitlePicker.launch(arrayOf("text/*", "application/x-subrip", "*/*"))
                        2 -> {
                            externalSubtitleUri = null
                            player?.let { p ->
                                p.trackSelectionParameters = p.trackSelectionParameters
                                    .buildUpon()
                                    .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                                    .build()
                            }
                        }
                    }
                }
                .show()
        }

        binding.btnPlayerPip.setOnClickListener {
            val ok = (activity as? MainActivity)?.enterVideoPictureInPicture() == true
            if (!ok) {
                Toast.makeText(requireContext(), "Picture-in-Picture is not supported on this head unit.", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnPlayerFullscreen.setOnClickListener {
            isFullscreen = !isFullscreen
            binding.videoBrowserColumn.visibility = if (isFullscreen) View.GONE else View.VISIBLE
            binding.btnPlayerFullscreen.text = if (isFullscreen) "Exit Full" else "Full"
            (activity as? MainActivity)?.setFullScreenPlayerMode(isFullscreen)
        }

        binding.btnTabUsbVideos.setOnClickListener { activeTab = 0; loadActiveVideoTab() }
        binding.btnTabCloudVideos.setOnClickListener { activeTab = 1; loadActiveVideoTab() }
        binding.btnTabWatchHistory.setOnClickListener { activeTab = 2; loadActiveVideoTab() }
    }

    private fun initPlayer() {
        if (player != null) return
        val lowRam = app.settingsStore.current.lowRamMode
        val loadControl = DefaultLoadControl.Builder()
            .setBufferDurationsMs(
                if (lowRam) 2000 else 4000,
                if (lowRam) 10000 else 25000,
                1000,
                2000
            )
            .setPrioritizeTimeOverSizeThresholds(true)
            .build()

        val renderersFactory = DefaultRenderersFactory(requireContext())
            .setEnableDecoderFallback(true)
        if (preferSoftwareDecoder) {
            renderersFactory.setMediaCodecSelector { mimeType, requiresSecure, requiresTunnel ->
                val all = MediaCodecSelector.DEFAULT.getDecoderInfos(mimeType, requiresSecure, requiresTunnel)
                val sw = all.filter { info: MediaCodecInfo ->
                    info.name.contains("google", true) || info.name.contains("c2.android", true) || info.softwareOnly
                }
                sw.ifEmpty { all }
            }
        }

        val httpFactory = DefaultHttpDataSource.Factory()
            .setUserAgent("MasterCloudCar/1.0")
            .setAllowCrossProtocolRedirects(true)
            .setConnectTimeoutMs(12_000)
            .setReadTimeoutMs(25_000)
        if (currentHeaders.isNotEmpty()) {
            httpFactory.setDefaultRequestProperties(currentHeaders)
        }

        val exo = ExoPlayer.Builder(requireContext(), renderersFactory)
            .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(requireContext(), httpFactory)))
            .setLoadControl(loadControl)
            .build()

        exo.addListener(object : Player.Listener {
            override fun onAudioSessionIdChanged(audioSessionId: Int) {
                attachLoudnessEnhancer(audioSessionId)
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                PlaybackHub.updateActiveVideo(currentTitle.takeIf { it.isNotBlank() }, isPlaying)
            }

            override fun onPlaybackStateChanged(playbackState: Int) {
                if (playbackState == Player.STATE_ENDED &&
                    loopPointBMs <= loopPointAMs &&
                    currentVideoList.isNotEmpty() &&
                    currentVideoIndex in 0 until currentVideoList.lastIndex
                ) {
                    currentVideoIndex++
                    handleVideoItemSelected(currentVideoList[currentVideoIndex])
                }
            }

            override fun onVideoSizeChanged(videoSize: VideoSize) {
                if (_binding != null && videoSize.height > 0) {
                    binding.txtVideoOverlayInfo.text =
                        "$currentTitle · ${videoSize.width}x${videoSize.height} · ${if (preferSoftwareDecoder) "SW" else "HW"}"
                }
            }

            override fun onPlayerError(error: PlaybackException) {
                app.crashRecovery.log("WARN", "MasterPlayer", "ExoPlayer error: ${error.errorCodeName}: ${error.message}")
                if (!preferSoftwareDecoder) {
                    // Automatic software decoding fallback on hardware codec error
                    preferSoftwareDecoder = true
                    if (_binding != null) binding.btnPlayerDecoder.text = "SW Auto"
                    val cur = currentUriOrUrl
                    val pos = exo.currentPosition
                    releasePlayer()
                    initPlayer()
                    if (!cur.isNullOrBlank()) {
                        playMedia(cur, currentTitle, currentSourceType, currentHeaders, 0, 0, resumeOverrideMs = pos)
                        Toast.makeText(requireContext(), "Hardware codec failed; switched to Software fallback.", Toast.LENGTH_SHORT).show()
                        return
                    }
                }
                Toast.makeText(requireContext(), "Playback error: ${error.message}", Toast.LENGTH_LONG).show()
            }
        })

        player = exo
        binding.exoPlayerView.player = exo
        attachLoudnessEnhancer(exo.audioSessionId)
        applyQualityBoostPreset()
        applyTrackLimits()
        startProgressRecorder()
    }

    private fun applyQualityBoostPreset() {
        val label = when (qualityBoostPreset) {
            1 -> "Boost: SD→HD"
            2 -> "Boost: Vivid"
            3 -> "Night: 30% Dim"
            4 -> "Night: 55% Dim"
            else -> "Quality Boost: Std"
        }
        binding.btnPlayerQualityBoost.text = label
        binding.viewNightDimmer.alpha = when (qualityBoostPreset) {
            3 -> 0.30f
            4 -> 0.55f
            else -> 0.0f
        }
        if (qualityBoostPreset == 1 || qualityBoostPreset == 2) {
            maxHeightConstraint = maxOf(maxHeightConstraint, 720)
            binding.btnPlayerQuality.text = if (maxHeightConstraint >= 2160) "Auto" else "${maxHeightConstraint}p Cap"
            applyTrackLimits()
        }
        val gainMb = when (qualityBoostPreset) {
            1 -> 400
            2 -> 700
            else -> 0
        }
        runCatching {
            loudnessEnhancer?.apply {
                setTargetGain(gainMb)
                enabled = gainMb > 0
            }
        }
    }

    private fun attachLoudnessEnhancer(audioSessionId: Int) {
        runCatching { loudnessEnhancer?.release() }
        loudnessEnhancer = null
        if (audioSessionId <= 0) return
        runCatching {
            loudnessEnhancer = LoudnessEnhancer(audioSessionId).apply {
                val gainMb = if (qualityBoostPreset == 1) 400 else if (qualityBoostPreset == 2) 700 else 0
                setTargetGain(gainMb)
                enabled = gainMb > 0
            }
        }
    }

    private fun clearAbLoop() {
        loopPointAMs = -1L
        loopPointBMs = -1L
        binding.btnPlayerAbLoop.text = "A-B Loop"
        binding.txtVideoAbBadge.visibility = View.GONE
    }

    private fun setScreenLocked(locked: Boolean) {
        isScreenLocked = locked
        binding.videoLockOverlay.visibility = if (locked) View.VISIBLE else View.GONE
        binding.exoPlayerView.useController = !locked
        binding.videoTransportStrip.alpha = if (locked) 0.3f else 1.0f
        binding.videoToolsStrip.alpha = if (locked) 0.3f else 1.0f
    }

    private fun showMediaInspectorDialog() {
        val exo = player
        val vf = exo?.videoFormat
        val af = exo?.audioFormat
        val bufMs = exo?.totalBufferedDuration ?: 0L
        val dropped = exo?.videoDecoderCounters?.droppedBufferCount ?: 0
        val rendered = exo?.videoDecoderCounters?.renderedOutputBufferCount ?: 0
        val info = buildString {
            appendLine("Title: ${currentTitle.ifBlank { "No video loaded" }}")
            appendLine("Source: $currentSourceType")
            appendLine("Video Codec: ${vf?.sampleMimeType ?: "N/A"} (${vf?.codecs ?: "-"})")
            appendLine("Resolution: ${vf?.width ?: 0}x${vf?.height ?: 0} @ ${if ((vf?.frameRate ?: 0f) > 0f) String.format("%.1f fps", vf!!.frameRate) else "N/A"}")
            appendLine("Bitrate: ${if ((vf?.bitrate ?: 0) > 0) "${vf!!.bitrate / 1000} kbps" else "Variable"}")
            appendLine("Audio: ${af?.sampleMimeType ?: "N/A"} (${af?.channelCount ?: 0} ch, ${af?.sampleRate ?: 0} Hz)")
            appendLine("Decoder Path: ${if (preferSoftwareDecoder) "Software Safe" else "Hardware MediaCodec (SW Fallback)"}")
            appendLine("Buffer Ahead: ${bufMs} ms | Frames Rendered: $rendered | Dropped: $dropped")
            append("Quality Boost: ${binding.btnPlayerQualityBoost.text} · Aspect: ${binding.btnPlayerAspect.text}")
        }
        AlertDialog.Builder(requireContext())
            .setTitle("MASTER PLAYER Inspector & Telemetry")
            .setMessage(info)
            .setPositiveButton("Close", null)
            .show()
    }

    private fun showBookmarksDialog() {
        val uri = currentUriOrUrl
        if (uri.isNullOrBlank()) {
            Toast.makeText(requireContext(), "Start playing a video first to add bookmarks.", Toast.LENGTH_SHORT).show()
            return
        }
        val prefs = requireContext().getSharedPreferences("mc_video_bookmarks", Context.MODE_PRIVATE)
        val raw = prefs.getString("items_json", "[]") ?: "[]"
        val arr = runCatching { JSONArray(raw) }.getOrDefault(JSONArray())
        val forMedia = mutableListOf<JSONObject>()
        for (i in 0 until arr.length()) {
            val o = arr.optJSONObject(i) ?: continue
            if (o.optString("uri") == uri) forMedia.add(o)
        }

        val labels = mutableListOf("+ Save Current Timestamp (${Formatters.formatDurationMs(player?.currentPosition ?: 0L)})")
        forMedia.forEach { b ->
            labels.add("${Formatters.formatDurationMs(b.optLong("posMs"))} · ${b.optString("label", "Scene Bookmark")}")
        }
        AlertDialog.Builder(requireContext())
            .setTitle("Timeline Bookmarks ($currentTitle)")
            .setItems(labels.toTypedArray()) { _, which ->
                if (which == 0) {
                    val pos = player?.currentPosition ?: 0L
                    val input = EditText(requireContext()).apply { hint = "Bookmark label (e.g. Highlight / Scene)" }
                    AlertDialog.Builder(requireContext())
                        .setTitle("Add Bookmark at ${Formatters.formatDurationMs(pos)}")
                        .setView(input)
                        .setPositiveButton("Save") { _, _ ->
                            val lbl = input.text.toString().trim().ifBlank { "Bookmark" }
                            arr.put(JSONObject().put("uri", uri).put("posMs", pos).put("label", lbl))
                            prefs.edit().putString("items_json", arr.toString()).apply()
                            Toast.makeText(requireContext(), "Saved bookmark at ${Formatters.formatDurationMs(pos)}", Toast.LENGTH_SHORT).show()
                        }
                        .setNegativeButton("Cancel", null)
                        .show()
                } else {
                    val b = forMedia[which - 1]
                    player?.seekTo(b.optLong("posMs", 0L))
                }
            }
            .setNeutralButton(if (forMedia.isNotEmpty()) "Clear All" else null) { _, _ ->
                val remaining = JSONArray()
                for (i in 0 until arr.length()) {
                    val o = arr.optJSONObject(i) ?: continue
                    if (o.optString("uri") != uri) remaining.put(o)
                }
                prefs.edit().putString("items_json", remaining.toString()).apply()
                Toast.makeText(requireContext(), "Cleared bookmarks for this video.", Toast.LENGTH_SHORT).show()
            }
            .show()
    }

    private fun applyTrackLimits() {
        val exo = player ?: return
        val maxW = when {
            maxHeightConstraint <= 360 -> 640
            maxHeightConstraint <= 480 -> 854
            maxHeightConstraint <= 600 -> 1024
            maxHeightConstraint <= 720 -> 1280
            maxHeightConstraint <= 1080 -> 1920
            else -> Int.MAX_VALUE
        }
        val maxH = if (maxHeightConstraint >= 2160) Int.MAX_VALUE else maxHeightConstraint
        exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
            .setMaxVideoSize(maxW, maxH)
            .build()
    }

    private fun handleVideoItemSelected(item: VideoLibraryItem) {
        val idxInList = currentVideoList.indexOfFirst { it.id == item.id }
        if (idxInList >= 0) currentVideoIndex = idxInList
        clearAbLoop()
        if (item.sourceType == "DRIVE" && item.storagePath != null) {
            viewLifecycleOwner.lifecycleScope.launch {
                val fakeCloud = com.mastercloud.car.core.api.CloudFile(
                    id = item.id.removePrefix("drive:"),
                    name = item.title,
                    parentFolderId = null,
                    storagePath = item.storagePath,
                    mimeType = item.mimeType,
                    sizeBytes = item.sizeBytes,
                    extension = item.title.substringAfterLast('.', ""),
                    isStarred = false,
                    createdAt = null,
                    updatedAt = null
                )
                val resolved = app.supabaseClient.resolvePlayableStreamUrl(fakeCloud)
                if (resolved == null) {
                    Toast.makeText(requireContext(), "Unable to stream ${item.title}", Toast.LENGTH_SHORT).show()
                    return@launch
                }
                playMedia(resolved.first, item.title, "DRIVE", resolved.second, item.width, item.height)
            }
            return
        }

        // Guardrail: warn before attempting 4K playback on low-spec Cortex-A7 2GB RAM hardware
        if (item.height >= 2000 || item.width >= 3500) {
            AlertDialog.Builder(requireContext())
                .setTitle("4K Video Detected (${item.width}x${item.height})")
                .setMessage("This car unit has a 1024x600 screen and 2GB RAM. 4K decoding may stutter or drop frames.\n\nYou can offload transcoding to MASTER GPU or try playback anyway.")
                .setPositiveButton("Try Playback") { _, _ ->
                    playMedia(item.uriOrUrl, item.title, item.sourceType, emptyMap(), item.width, item.height)
                }
                .setNeutralButton("Open MASTER GPU") { _, _ ->
                    (activity as? MainActivity)?.navigateTo(MainActivity.TAB_GPU)
                }
                .setNegativeButton("Cancel", null)
                .show()
            return
        }

        playMedia(item.uriOrUrl, item.title, item.sourceType, emptyMap(), item.width, item.height)
    }

    private fun playMedia(
        uriOrUrl: String,
        title: String,
        sourceType: String,
        headers: Map<String, String>,
        width: Int,
        height: Int,
        resumeOverrideMs: Long? = null,
    ) {
        currentUriOrUrl = uriOrUrl
        currentTitle = title
        currentSourceType = sourceType
        currentHeaders = headers

        if (headers.isNotEmpty()) {
            releasePlayer()
        }
        initPlayer()
        val exo = player ?: return

        viewLifecycleOwner.lifecycleScope.launch {
            val savedPos = resumeOverrideMs ?: withContext(Dispatchers.IO) {
                app.database.watchHistoryDao().getByKey(uriOrUrl)?.positionMs ?: 0L
            }

            val builder = MediaItem.Builder().setUri(Uri.parse(uriOrUrl))
            externalSubtitleUri?.let { subUri ->
                val mime = if (subUri.toString().endsWith(".vtt", true)) MimeTypes.TEXT_VTT else MimeTypes.APPLICATION_SUBRIP
                builder.setSubtitleConfigurations(
                    listOf(
                        MediaItem.SubtitleConfiguration.Builder(subUri)
                            .setMimeType(mime)
                            .setSelectionFlags(C.SELECTION_FLAG_DEFAULT)
                            .build()
                    )
                )
            }

            exo.setMediaItem(builder.build())
            exo.prepare()
            if (savedPos > 3000L) exo.seekTo(savedPos)
            exo.setPlaybackSpeed(playbackSpeed)
            exo.playWhenReady = true
            binding.txtVideoOverlayInfo.text = "$title · ${if (width > 0) "${width}x$height" else sourceType}"
            PlaybackHub.updateActiveVideo(title, true)
        }
    }

    private fun loadActiveVideoTab() {
        viewLifecycleOwner.lifecycleScope.launch {
            if (activeTab == 0 && app.turboEngine.cachedVideos.isNotEmpty()) {
                currentVideoList = app.turboEngine.cachedVideos
                adapter.submit(app.turboEngine.cachedVideos)
                binding.txtVideoBrowserStatus.text = "${app.turboEngine.cachedVideos.size} video(s) ready"
            } else {
                binding.txtVideoBrowserStatus.text = when (activeTab) {
                    0 -> "Scanning USB flash drive & device videos..."
                    1 -> "Loading Master Drive cloud videos..."
                    else -> "Loading watch history & resume points..."
                }
            }

            val list: List<VideoLibraryItem> = when (activeTab) {
                0 -> scanner.scanVideos().also {
                    app.turboEngine.cachedVideos = it
                    app.turboEngine.updateCachedCounts()
                }
                1 -> {
                    if (app.supabaseClient.session.value == null || app.settingsStore.current.offlineMode) {
                        emptyList()
                    } else {
                        when (val res = app.supabaseClient.listMediaFiles("video/")) {
                            is ApiResult.Ok -> res.value.map { f ->
                                VideoLibraryItem(
                                    id = "drive:${f.id}",
                                    title = f.name,
                                    sourceType = "DRIVE",
                                    uriOrUrl = f.storagePath,
                                    sizeBytes = f.sizeBytes,
                                    durationMs = 0L,
                                    width = 0,
                                    height = 0,
                                    mimeType = f.mimeType,
                                    storagePath = f.storagePath
                                )
                            }
                            is ApiResult.Err -> emptyList()
                        }
                    }
                }
                else -> emptyList()
            }

            if (activeTab == 2) {
                app.database.watchHistoryDao().observeRecent().collect { rows ->
                    if (_binding == null || activeTab != 2) return@collect
                    val mapped = rows.map { r ->
                        VideoLibraryItem(
                            id = r.mediaKey,
                            title = r.title,
                            sourceType = r.sourceType,
                            uriOrUrl = r.uriOrPath,
                            sizeBytes = 0L,
                            durationMs = r.durationMs,
                            width = 0,
                            height = 0,
                            mimeType = "video/*"
                        )
                    }
                    currentVideoList = mapped
                    adapter.submit(mapped)
                    binding.txtVideoBrowserStatus.text = "${mapped.size} watched video(s)"
                }
                return@launch
            }

            if (_binding == null) return@launch
            currentVideoList = list
            adapter.submit(list)
            binding.txtVideoBrowserStatus.text = when {
                activeTab == 1 && app.supabaseClient.session.value == null -> "Sign in to stream Drive videos"
                else -> "${list.size} video(s) found"
            }
        }
    }

    private fun showTrackSelectionDialog(trackType: Int, title: String) {
        val exo = player ?: return
        val groups = exo.currentTracks.groups.filter { it.type == trackType }
        if (groups.isEmpty()) {
            Toast.makeText(requireContext(), "No selectable $title streams in this media.", Toast.LENGTH_SHORT).show()
            return
        }
        val labels = mutableListOf<String>()
        val actions = mutableListOf<() -> Unit>()
        for ((gIdx, g) in groups.withIndex()) {
            for (tIdx in 0 until g.length) {
                val fmt = g.getTrackFormat(tIdx)
                val label = fmt.label ?: fmt.language ?: "$title ${gIdx + 1}.${tIdx + 1}"
                labels.add(if (g.isTrackSelected(tIdx)) "✓ $label" else label)
                actions.add {
                    exo.trackSelectionParameters = exo.trackSelectionParameters.buildUpon()
                        .setTrackTypeDisabled(trackType, false)
                        .setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, tIdx))
                        .build()
                }
            }
        }
        AlertDialog.Builder(requireContext())
            .setTitle(title)
            .setItems(labels.toTypedArray()) { _, which -> actions[which]() }
            .show()
    }

    private fun startProgressRecorder() {
        progressSaveJob?.cancel()
        progressSaveJob = viewLifecycleOwner.lifecycleScope.launch {
            var tick = 0
            while (isActive) {
                val exo = player
                val uri = currentUriOrUrl
                if (exo != null && exo.isPlaying) {
                    val pos = exo.currentPosition
                    if (loopPointAMs >= 0L && loopPointBMs > loopPointAMs + 500L && pos >= loopPointBMs) {
                        exo.seekTo(loopPointAMs)
                    }
                    if (!uri.isNullOrBlank() && tick % 10 == 0) {
                        val dur = exo.duration.coerceAtLeast(0L)
                        withContext(Dispatchers.IO) {
                            app.database.watchHistoryDao().upsert(
                                WatchHistoryEntity(
                                    mediaKey = uri,
                                    title = currentTitle.ifBlank { "Video" },
                                    sourceType = currentSourceType,
                                    uriOrPath = uri,
                                    positionMs = pos,
                                    durationMs = dur,
                                    lastWatchedAt = System.currentTimeMillis()
                                )
                            )
                        }
                    }
                }
                tick++
                delay(400L)
            }
        }
    }

    private fun resolveDisplayName(uri: Uri): String {
        requireContext().contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return c.getString(0) ?: "video"
        }
        return uri.lastPathSegment ?: "video"
    }

    private fun releasePlayer() {
        progressSaveJob?.cancel()
        runCatching { loudnessEnhancer?.release() }
        loudnessEnhancer = null
        player?.release()
        player = null
        PlaybackHub.updateActiveVideo(null, false)
    }

    override fun onStop() {
        super.onStop()
        val inPip = activity?.isInPictureInPictureMode == true
        if (!inPip) {
            player?.pause()
        }
    }

    override fun onDestroyView() {
        if (isFullscreen) {
            (activity as? MainActivity)?.setFullScreenPlayerMode(false)
        }
        releasePlayer()
        _binding = null
        super.onDestroyView()
    }

    companion object {
        private const val ARG_URI = "arg_uri"
        private const val ARG_TITLE = "arg_title"
        private const val ARG_SOURCE = "arg_source"
        private const val ARG_HDR_KEYS = "arg_hdr_keys"
        private const val ARG_HDR_VALS = "arg_hdr_vals"

        fun newInstance(uriOrUrl: String, title: String, sourceType: String, headers: Map<String, String>): MasterPlayerFragment {
            return MasterPlayerFragment().apply {
                arguments = Bundle().apply {
                    putString(ARG_URI, uriOrUrl)
                    putString(ARG_TITLE, title)
                    putString(ARG_SOURCE, sourceType)
                    putStringArray(ARG_HDR_KEYS, headers.keys.toTypedArray())
                    putStringArray(ARG_HDR_VALS, headers.values.toTypedArray())
                }
            }
        }
    }
}

private class VideoListAdapter(
    private val scanner: MediaScannerRepository,
    private val onLoadThumb: (VideoLibraryItem, ImageView) -> Unit,
    private val onClick: (VideoLibraryItem) -> Unit,
) : RecyclerView.Adapter<VideoListAdapter.VH>() {

    private val items = mutableListOf<VideoLibraryItem>()

    fun submit(list: List<VideoLibraryItem>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val thumb: ImageView = v.findViewById(R.id.imgVideoThumb)
        val title: TextView = v.findViewById(R.id.txtVideoTitle)
        val meta: TextView = v.findViewById(R.id.txtVideoMeta)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_video_entry, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val item = items[position]
        holder.title.text = item.title
        val resStr = if (item.width > 0) "${item.width}x${item.height}" else Formatters.formatBytes(item.sizeBytes)
        holder.meta.text = "${item.sourceType} · ${Formatters.formatDurationMs(item.durationMs)} · $resStr"
        holder.thumb.setImageDrawable(null)
        holder.thumb.tag = item.id
        if (item.sourceType == "USB" || item.sourceType == "LOCAL") {
            onLoadThumb(item, holder.thumb)
        }
        holder.itemView.setOnClickListener { onClick(item) }
        @Suppress("UNUSED_VARIABLE")
        val unused = scanner
    }
}
