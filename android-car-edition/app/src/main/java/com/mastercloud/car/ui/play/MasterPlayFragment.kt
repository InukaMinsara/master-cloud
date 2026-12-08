package com.mastercloud.car.ui.play

import android.content.Intent
import android.os.Bundle
import androidx.core.content.ContextCompat
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AlertDialog
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.data.MusicFavoriteEntity
import com.mastercloud.car.core.data.MusicPlaylistEntity
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentMasterPlayBinding
import com.mastercloud.car.playback.AudioTrackItem
import com.mastercloud.car.playback.MasterPlayService
import com.mastercloud.car.playback.MediaScannerRepository
import com.mastercloud.car.playback.PlaybackHub
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.util.UUID

private sealed class PlayListRow {
    data class TrackRow(val track: AudioTrackItem) : PlayListRow()
    data class GroupRow(val label: String, val subtitle: String, val tracks: List<AudioTrackItem>) : PlayListRow()
    data class PlaylistRow(val playlist: MusicPlaylistEntity) : PlayListRow()
}

class MasterPlayFragment : Fragment() {

    private var _binding: FragmentMasterPlayBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private lateinit var scanner: MediaScannerRepository
    private lateinit var adapter: PlayListAdapter

    private var localUsbCache: List<AudioTrackItem> = emptyList()
    private var activeTab = 0 // 0=Local/USB, 1=Drive, 2=Online, 3=Albums, 4=Artists, 5=Playlists, 6=Fav, 7=Recent, 8=Queue
    private var activeMood = "driving"
    private var lastLoadedTrackArtId: String? = null
    private var userSeeking = false

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterPlayBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)
        scanner = MediaScannerRepository(requireContext(), app.settingsStore, app.usbStorageManager, app.cacheManager)

        adapter = PlayListAdapter(
            onPrimaryClick = { row, pos -> handleRowClick(row, pos) },
            onMoreClick = { row, pos -> handleRowAction(row, pos) }
        )
        binding.rvPlayList.layoutManager = LinearLayoutManager(requireContext())
        binding.rvPlayList.setHasFixedSize(true)
        binding.rvPlayList.setItemViewCacheSize(14)
        binding.rvPlayList.adapter = adapter

        setupTransportAndTabs()
        observePlaybackAndVisualizer()
        loadTabData()
    }

    private fun setupTransportAndTabs() {
        binding.btnPlayToggle.setOnClickListener { PlaybackHub.togglePlaybackIntent(requireContext()) }
        binding.btnPlayNext.setOnClickListener { PlaybackHub.nextTrackIntent(requireContext()) }
        binding.btnPlayPrev.setOnClickListener { PlaybackHub.prevTrackIntent(requireContext()) }

        binding.btnPlayShuffle.setOnClickListener {
            ContextCompat.startForegroundService(
                requireContext(),
                Intent(requireContext(), MasterPlayService::class.java).setAction(MasterPlayService.ACTION_TOGGLE_SHUFFLE)
            )
        }
        binding.btnPlayRepeat.setOnClickListener {
            ContextCompat.startForegroundService(
                requireContext(),
                Intent(requireContext(), MasterPlayService::class.java).setAction(MasterPlayService.ACTION_CYCLE_REPEAT)
            )
        }
        binding.btnPlayEq.setOnClickListener { showEqualizerDialog() }

        binding.btnPlayFavCurrent.setOnClickListener {
            val cur = PlaybackHub.state.value.currentTrack ?: return@setOnClickListener
            toggleFavorite(cur)
        }

        binding.btnPlayLyrics.setOnClickListener {
            showLyricsDialog()
        }

        binding.seekPlayProgress.setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
            override fun onProgressChanged(seekBar: SeekBar?, progress: Int, fromUser: Boolean) {}
            override fun onStartTrackingTouch(seekBar: SeekBar?) { userSeeking = true }
            override fun onStopTrackingTouch(seekBar: SeekBar?) {
                userSeeking = false
                val dur = PlaybackHub.state.value.durationMs
                if (dur > 0) {
                    val pos = (dur * ((seekBar?.progress ?: 0) / 1000.0)).toLong()
                    ContextCompat.startForegroundService(
                        requireContext(),
                        Intent(requireContext(), MasterPlayService::class.java)
                            .setAction(MasterPlayService.ACTION_SEEK)
                            .putExtra(MasterPlayService.EXTRA_POSITION_MS, pos)
                    )
                }
            }
        })

        val tabViews = listOf(
            0 to binding.tabPlayLocalUsb,
            1 to binding.tabPlayDrive,
            2 to binding.tabPlayOnline,
            3 to binding.tabPlayAlbums,
            4 to binding.tabPlayArtists,
            5 to binding.tabPlayPlaylists,
            6 to binding.tabPlayFavorites,
            7 to binding.tabPlayRecent,
            8 to binding.tabPlayQueue,
        )
        fun updateTabHighlights() {
            tabViews.forEach { (idx, btn) -> btn.alpha = if (idx == activeTab) 1.0f else 0.55f }
            binding.scrollPlayMoods.visibility = if (activeTab == 2) View.VISIBLE else View.GONE
        }
        tabViews.forEach { (idx, btn) ->
            btn.setOnClickListener {
                activeTab = idx
                updateTabHighlights()
                loadTabData()
            }
        }
        updateTabHighlights()

        val moodChips = listOf(
            "driving" to binding.chipMoodDriving,
            "chill" to binding.chipMoodChill,
            "lofi" to binding.chipMoodLofi,
            "jazz" to binding.chipMoodJazz,
            "electronic" to binding.chipMoodElectronic,
            "focus" to binding.chipMoodFocus,
        )
        moodChips.forEach { (m, btn) ->
            btn.setOnClickListener {
                activeMood = m
                activeTab = 2
                binding.edtPlaySearch.setText("")
                moodChips.forEach { (k, b) -> b.alpha = if (k == activeMood) 1.0f else 0.55f }
                updateTabHighlights()
                loadTabData()
            }
        }

        binding.btnPlaySearchGo.setOnClickListener { loadTabData() }
        binding.edtPlaySearch.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                loadTabData()
                true
            } else false
        }
        binding.btnPlayCreatePlaylist.setOnClickListener { promptCreatePlaylist() }
    }

    private fun observePlaybackAndVisualizer() {
        viewLifecycleOwner.lifecycleScope.launch {
            PlaybackHub.state.collect { st ->
                if (_binding == null) return@collect
                val trk = st.currentTrack
                binding.txtPlayTitle.text = trk?.title ?: "No Track Playing"
                binding.txtPlayArtist.text = if (trk != null) "${trk.artist} · ${trk.album} (${trk.sourceType})" else "USB · Local · Drive · Bluetooth"
                binding.btnPlayToggle.setImageResource(if (st.isPlaying) R.drawable.ic_pause else R.drawable.ic_play)
                binding.btnPlayShuffle.text = if (st.shuffleEnabled) "Shuffle: ON" else "Shuffle"
                binding.btnPlayRepeat.text = when (st.repeatMode) {
                    1 -> "Repeat: All"
                    2 -> "Repeat: 1"
                    else -> "Repeat"
                }

                if (!userSeeking) {
                    binding.txtPlayPos.text = Formatters.formatDurationMs(st.positionMs)
                    binding.txtPlayDur.text = Formatters.formatDurationMs(st.durationMs)
                    binding.seekPlayProgress.max = 1000
                    binding.seekPlayProgress.progress = if (st.durationMs > 0) {
                        ((st.positionMs.toDouble() / st.durationMs.toDouble()) * 1000.0).toInt().coerceIn(0, 1000)
                    } else 0
                }

                if (trk != null && trk.id != lastLoadedTrackArtId) {
                    lastLoadedTrackArtId = trk.id
                    if (trk.sourceType == "LOCAL" || trk.sourceType == "USB") {
                        val bmp = scanner.loadBoundedThumbnail(trk.uriOrUrl, isVideo = false)
                        if (_binding != null) {
                            if (bmp != null) binding.imgPlayCoverArt.setImageBitmap(bmp)
                            else binding.imgPlayCoverArt.setImageResource(R.drawable.ic_nav_play)
                        }
                    } else {
                        binding.imgPlayCoverArt.setImageResource(R.drawable.ic_nav_play)
                    }
                    PlaybackHub.startVisualizer(PlaybackHub.activeAudioSessionId, app.settingsStore.current.lowRamMode)
                }

                if (activeTab == 8) {
                    adapter.submit(st.queue.map { PlayListRow.TrackRow(it) })
                }
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            PlaybackHub.waveformBytes.collect { bytes ->
                if (_binding != null) {
                    binding.playVisualizer.updateWaveform(bytes, PlaybackHub.state.value.isPlaying)
                }
            }
        }
    }

    private fun loadTabData() {
        val query = binding.edtPlaySearch.text.toString().trim()
        viewLifecycleOwner.lifecycleScope.launch {
            when (activeTab) {
                0 -> {
                    if (query.isBlank() && app.turboEngine.cachedAudioTracks.isNotEmpty()) {
                        localUsbCache = app.turboEngine.cachedAudioTracks
                        adapter.submit(localUsbCache.map { PlayListRow.TrackRow(it) })
                    }
                    val tracks = scanner.scanAudio()
                    localUsbCache = tracks
                    app.turboEngine.cachedAudioTracks = tracks
                    app.turboEngine.updateCachedCounts()
                    val filtered = if (query.isBlank()) tracks else tracks.filter {
                        it.title.contains(query, true) || it.artist.contains(query, true) || it.album.contains(query, true)
                    }
                    adapter.submit(filtered.map { PlayListRow.TrackRow(it) })
                }
                1 -> {
                    if (app.supabaseClient.session.value == null || app.settingsStore.current.offlineMode) {
                        adapter.submit(emptyList())
                        Toast.makeText(requireContext(), "Sign in (online) to browse Master Drive audio.", Toast.LENGTH_SHORT).show()
                        return@launch
                    }
                    when (val res = app.supabaseClient.listMediaFiles("audio/")) {
                        is ApiResult.Ok -> {
                            val list = res.value.filter { query.isBlank() || it.name.contains(query, true) }.map { f ->
                                PlayListRow.TrackRow(
                                    AudioTrackItem(
                                        id = "drive:${f.id}",
                                        title = f.name.substringBeforeLast('.'),
                                        artist = "Master Drive Cloud",
                                        album = "Cloud Audio",
                                        sourceType = "DRIVE",
                                        uriOrUrl = f.storagePath,
                                        durationMs = 0L,
                                        mimeType = f.mimeType
                                    )
                                )
                            }
                            adapter.submit(list)
                        }
                        is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show()
                    }
                }
                2 -> {
                    if (query.isBlank() && app.turboEngine.cachedRadioTracks.isNotEmpty()) {
                        adapter.submit(app.turboEngine.cachedRadioTracks.map { PlayListRow.TrackRow(it) })
                    }
                    when (val res = app.gatewayClient.searchOnlineMusic(query, activeMood)) {
                        is ApiResult.Ok -> {
                            val mapped = res.value.map { t ->
                                AudioTrackItem(
                                    id = t.id,
                                    title = t.title,
                                    artist = t.artist,
                                    album = "${t.providerLabel} · ${t.album}",
                                    sourceType = "ONLINE",
                                    uriOrUrl = t.streamUrl,
                                    durationMs = t.durationSec * 1000L
                                )
                            }
                            if (query.isBlank()) app.turboEngine.cachedRadioTracks = mapped
                            adapter.submit(mapped.map { PlayListRow.TrackRow(it) })
                        }
                        is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show()
                    }
                }
                3 -> {
                    val base = localUsbCache.ifEmpty { scanner.scanAudio().also { localUsbCache = it } }
                    val grouped = base.groupBy { it.album }.entries.sortedBy { it.key }.map { (alb, list) ->
                        PlayListRow.GroupRow(alb, "${list.size} track(s) · ${list.first().artist}", list)
                    }
                    adapter.submit(grouped)
                }
                4 -> {
                    val base = localUsbCache.ifEmpty { scanner.scanAudio().also { localUsbCache = it } }
                    val grouped = base.groupBy { it.artist }.entries.sortedBy { it.key }.map { (art, list) ->
                        PlayListRow.GroupRow(art, "${list.size} track(s)", list)
                    }
                    adapter.submit(grouped)
                }
                5 -> {
                    app.database.musicDao().observePlaylists().collect { pls ->
                        if (_binding == null || activeTab != 5) return@collect
                        adapter.submit(pls.map { PlayListRow.PlaylistRow(it) })
                    }
                }
                6 -> {
                    app.database.musicDao().observeFavorites().collect { favs ->
                        if (_binding == null || activeTab != 6) return@collect
                        adapter.submit(favs.map { f ->
                            PlayListRow.TrackRow(
                                AudioTrackItem(f.trackId, f.title, f.artist, f.album, f.sourceType, f.uriOrPath, f.durationMs)
                            )
                        })
                    }
                }
                7 -> {
                    app.database.musicDao().observeHistory().collect { hist ->
                        if (_binding == null || activeTab != 7) return@collect
                        adapter.submit(hist.map { h ->
                            PlayListRow.TrackRow(
                                AudioTrackItem(h.trackId, h.title, h.artist, "Recently Played", h.sourceType, h.uriOrPath, 0L)
                            )
                        })
                    }
                }
                8 -> {
                    adapter.submit(PlaybackHub.state.value.queue.map { PlayListRow.TrackRow(it) })
                }
            }
        }
    }

    private fun handleRowClick(row: PlayListRow, pos: Int) {
        when (row) {
            is PlayListRow.TrackRow -> {
                if (row.track.sourceType == "DRIVE" && !row.track.uriOrUrl.startsWith("http")) {
                    // Resolve signed cloud stream URL on demand
                    viewLifecycleOwner.lifecycleScope.launch {
                        val cf = com.mastercloud.car.core.api.CloudFile(
                            id = row.track.id.removePrefix("drive:"),
                            name = row.track.title,
                            parentFolderId = null,
                            storagePath = row.track.uriOrUrl,
                            mimeType = row.track.mimeType,
                            sizeBytes = 0L,
                            extension = "",
                            isStarred = false,
                            createdAt = null,
                            updatedAt = null
                        )
                        val resolved = app.supabaseClient.resolvePlayableStreamUrl(cf)
                        if (resolved == null) {
                            Toast.makeText(requireContext(), "Unable to stream cloud track", Toast.LENGTH_SHORT).show()
                            return@launch
                        }
                        val playable = row.track.copy(uriOrUrl = resolved.first, headers = resolved.second)
                        MasterPlayService.playQueue(requireContext(), listOf(playable), 0)
                    }
                } else {
                    val allTracks = adapter.currentRows().filterIsInstance<PlayListRow.TrackRow>().map { it.track }
                    val idx = allTracks.indexOfFirst { it.id == row.track.id }.coerceAtLeast(0)
                    MasterPlayService.playQueue(requireContext(), allTracks, idx)
                }
            }
            is PlayListRow.GroupRow -> {
                MasterPlayService.playQueue(requireContext(), row.tracks, 0)
            }
            is PlayListRow.PlaylistRow -> {
                val ids = parsePlaylistIds(row.playlist.trackIdsJson)
                val base = localUsbCache
                val tracks = ids.mapNotNull { id -> base.firstOrNull { it.id == id } }
                if (tracks.isEmpty()) {
                    Toast.makeText(requireContext(), "No matching local/USB tracks found for playlist.", Toast.LENGTH_SHORT).show()
                } else {
                    MasterPlayService.playQueue(requireContext(), tracks, 0)
                }
            }
        }
        @Suppress("UNUSED_VARIABLE")
        val unused = pos
    }

    private fun handleRowAction(row: PlayListRow, pos: Int) {
        when (row) {
            is PlayListRow.TrackRow -> {
                val t = row.track
                val options = if (activeTab == 8) {
                    arrayOf("Play Now", "Toggle Favorite", "Remove from Queue")
                } else {
                    arrayOf("Play Now", "Toggle Favorite", "Add to Playlist")
                }
                AlertDialog.Builder(requireContext())
                    .setTitle(t.title)
                    .setItems(options) { _, which ->
                        when (which) {
                            0 -> handleRowClick(row, pos)
                            1 -> toggleFavorite(t)
                            2 -> {
                                if (activeTab == 8) {
                                    ContextCompat.startForegroundService(
                                        requireContext(),
                                        Intent(requireContext(), MasterPlayService::class.java)
                                            .setAction(MasterPlayService.ACTION_REMOVE_QUEUE_ITEM)
                                            .putExtra(MasterPlayService.EXTRA_START_INDEX, pos)
                                    )
                                } else {
                                    promptAddToPlaylist(t)
                                }
                            }
                        }
                    }
                    .show()
            }
            is PlayListRow.PlaylistRow -> {
                AlertDialog.Builder(requireContext())
                    .setTitle(row.playlist.name)
                    .setItems(arrayOf("Play Playlist", "Delete Playlist")) { _, which ->
                        if (which == 0) handleRowClick(row, pos)
                        else {
                            viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
                                app.database.musicDao().deletePlaylist(row.playlist.id)
                            }
                        }
                    }
                    .show()
            }
            is PlayListRow.GroupRow -> handleRowClick(row, pos)
        }
    }

    private fun toggleFavorite(track: AudioTrackItem) {
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val dao = app.database.musicDao()
            val exists = dao.isFavorite(track.id)
            if (exists) {
                dao.removeFavorite(track.id)
            } else {
                dao.addFavorite(
                    MusicFavoriteEntity(
                        trackId = track.id,
                        title = track.title,
                        artist = track.artist,
                        album = track.album,
                        sourceType = track.sourceType,
                        uriOrPath = track.uriOrUrl,
                        durationMs = track.durationMs,
                        addedAt = System.currentTimeMillis()
                    )
                )
            }
            withContext(Dispatchers.Main) {
                Toast.makeText(
                    requireContext(),
                    if (exists) "Removed from Favorites" else "Added to Favorites",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun promptCreatePlaylist() {
        val input = EditText(requireContext()).apply { hint = "Playlist name" }
        AlertDialog.Builder(requireContext())
            .setTitle("Create Playlist")
            .setView(input)
            .setPositiveButton("Create") { _, _ ->
                val name = input.text.toString().trim()
                if (name.isNotBlank()) {
                    viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
                        app.database.musicDao().upsertPlaylist(
                            MusicPlaylistEntity(
                                id = UUID.randomUUID().toString(),
                                name = name,
                                trackIdsJson = "[]",
                                updatedAt = System.currentTimeMillis()
                            )
                        )
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun promptAddToPlaylist(track: AudioTrackItem) {
        viewLifecycleOwner.lifecycleScope.launch {
            app.database.musicDao().observePlaylists().collect { playlists ->
                if (playlists.isEmpty()) {
                    Toast.makeText(requireContext(), "Create a playlist first using '+ Playlist'.", Toast.LENGTH_SHORT).show()
                } else {
                    AlertDialog.Builder(requireContext())
                        .setTitle("Add \"${track.title}\" to Playlist")
                        .setItems(playlists.map { it.name }.toTypedArray()) { _, idx ->
                            val pl = playlists[idx]
                            val arr = JSONArray(pl.trackIdsJson)
                            arr.put(track.id)
                            viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
                                app.database.musicDao().upsertPlaylist(
                                    pl.copy(trackIdsJson = arr.toString(), updatedAt = System.currentTimeMillis())
                                )
                            }
                            Toast.makeText(requireContext(), "Added to ${pl.name}", Toast.LENGTH_SHORT).show()
                        }
                        .show()
                }
                throw kotlinx.coroutines.CancellationException("One-shot picker")
            }
        }
    }

    private fun showLyricsDialog() {
        val trk = PlaybackHub.state.value.currentTrack
        if (trk == null) {
            Toast.makeText(requireContext(), "Play a track first to view lyrics.", Toast.LENGTH_SHORT).show()
            return
        }
        Toast.makeText(requireContext(), "Fetching synced lyrics for ${trk.title}...", Toast.LENGTH_SHORT).show()
        viewLifecycleOwner.lifecycleScope.launch {
            val lrc = app.gatewayClient.fetchLyrics(trk.artist, trk.title)
            if (_binding == null) return@launch
            AlertDialog.Builder(requireContext())
                .setTitle("MASTER PLAY Lyrics · ${trk.title}")
                .setMessage(lrc?.take(4000) ?: "No synchronized lyrics found in LRCLIB for \"${trk.title}\" by ${trk.artist}.")
                .setPositiveButton("Close", null)
                .show()
        }
    }

    private fun showEqualizerDialog() {
        val st = PlaybackHub.state.value
        if (!st.eqSupported || st.eqPresetNames.isEmpty()) {
            Toast.makeText(requireContext(), "Start playing audio or check head unit Equalizer HAL support.", Toast.LENGTH_LONG).show()
            return
        }
        AlertDialog.Builder(requireContext())
            .setTitle("Hardware Equalizer Presets")
            .setSingleChoiceItems(st.eqPresetNames.toTypedArray(), st.eqCurrentPreset) { dlg, which ->
                if (PlaybackHub.selectEqPreset(which)) {
                    app.settingsStore.update { it.copy(playEqPreset = which) }
                }
                dlg.dismiss()
            }
            .setNegativeButton("Close", null)
            .show()
    }

    private fun parsePlaylistIds(json: String): List<String> {
        return runCatching {
            val arr = JSONArray(json)
            (0 until arr.length()).map { arr.getString(it) }
        }.getOrDefault(emptyList())
    }

    override fun onStop() {
        PlaybackHub.stopVisualizer()
        super.onStop()
    }

    override fun onDestroyView() {
        PlaybackHub.stopVisualizer()
        _binding = null
        super.onDestroyView()
    }
}

private class PlayListAdapter(
    private val onPrimaryClick: (PlayListRow, Int) -> Unit,
    private val onMoreClick: (PlayListRow, Int) -> Unit,
) : RecyclerView.Adapter<PlayListAdapter.VH>() {

    private val items = mutableListOf<PlayListRow>()

    fun submit(list: List<PlayListRow>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    fun currentRows(): List<PlayListRow> = items.toList()

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val badge: TextView = v.findViewById(R.id.txtAudioBadge)
        val title: TextView = v.findViewById(R.id.txtAudioTitle)
        val subtitle: TextView = v.findViewById(R.id.txtAudioSubtitle)
        val action: TextView = v.findViewById(R.id.btnAudioAction)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_audio_track, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val row = items[position]
        when (row) {
            is PlayListRow.TrackRow -> {
                val t = row.track
                holder.badge.text = t.sourceType
                holder.title.text = t.title
                holder.subtitle.text = "${t.artist} · ${t.album} · ${Formatters.formatDurationMs(t.durationMs)}"
            }
            is PlayListRow.GroupRow -> {
                holder.badge.text = "GRP"
                holder.title.text = row.label
                holder.subtitle.text = row.subtitle
            }
            is PlayListRow.PlaylistRow -> {
                holder.badge.text = "LIST"
                holder.title.text = row.playlist.name
                val count = runCatching { JSONArray(row.playlist.trackIdsJson).length() }.getOrDefault(0)
                holder.subtitle.text = "$count track(s)"
            }
        }
        holder.itemView.setOnClickListener { onPrimaryClick(row, position) }
        holder.action.setOnClickListener { onMoreClick(row, position) }
    }
}
