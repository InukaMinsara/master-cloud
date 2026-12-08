package com.mastercloud.car.ui.drive

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.EditText
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.core.content.FileProvider
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.api.CloudFile
import com.mastercloud.car.core.api.CloudFolder
import com.mastercloud.car.core.data.OfflineFileEntity
import com.mastercloud.car.core.data.TransferJobEntity
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.core.work.TransferWorker
import com.mastercloud.car.databinding.FragmentMasterDriveBinding
import com.mastercloud.car.playback.AudioTrackItem
import com.mastercloud.car.playback.MasterPlayService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.util.UUID

sealed class DriveEntry {
    data class FolderEntry(val folder: CloudFolder) : DriveEntry()
    data class FileEntry(val file: CloudFile) : DriveEntry()
    data class OfflineEntry(val offline: OfflineFileEntity) : DriveEntry()
}

class MasterDriveFragment : Fragment() {

    private var _binding: FragmentMasterDriveBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private val folderStack = mutableListOf<Pair<String?, String>>(null to "My Cloud Drive")
    private var showingOfflineCache = false
    private var activeCategoryFilter: String? = null // null=All, "video/", "audio/", "image/", "docs"

    private lateinit var entriesAdapter: DriveEntriesAdapter
    private lateinit var transfersAdapter: TransfersAdapter

    private val uploadPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) enqueueUploadFromUri(uri)
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterDriveBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        entriesAdapter = DriveEntriesAdapter(
            onPrimaryClick = { entry -> handlePrimaryAction(entry) },
            onMoreClick = { entry -> showEntryActions(entry) }
        )
        transfersAdapter = TransfersAdapter { job ->
            viewLifecycleOwner.lifecycleScope.launch {
                app.database.transferDao().upsert(job.copy(status = "QUEUED", updatedAt = System.currentTimeMillis()))
                TransferWorker.enqueue(requireContext(), job.id)
            }
        }

        binding.rvDriveEntries.layoutManager = LinearLayoutManager(requireContext())
        binding.rvDriveEntries.setHasFixedSize(true)
        binding.rvDriveEntries.setItemViewCacheSize(14)
        binding.rvDriveEntries.adapter = entriesAdapter

        binding.rvTransfers.layoutManager = LinearLayoutManager(requireContext())
        binding.rvTransfers.adapter = transfersAdapter

        binding.btnDriveGoSignIn.setOnClickListener {
            (activity as? MainActivity)?.openAccountLoginDialog(isStartupPrompt = false) {
                loadCurrentFolder()
            }
        }

        setupCategoryChips()

        binding.btnDriveUp.setOnClickListener {
            if (showingOfflineCache) {
                showingOfflineCache = false
                loadCurrentFolder()
            } else if (folderStack.size > 1) {
                folderStack.removeAt(folderStack.lastIndex)
                loadCurrentFolder()
            }
        }

        binding.btnDriveModeOffline.setOnClickListener {
            showingOfflineCache = !showingOfflineCache
            binding.btnDriveModeOffline.text = if (showingOfflineCache) "Cloud View" else "Offline Cache"
            loadCurrentFolder()
        }

        binding.btnDriveRefresh.setOnClickListener {
            val q = binding.edtDriveSearch.text.toString().trim()
            loadCurrentFolder(searchQuery = q.takeIf { it.isNotBlank() })
        }

        binding.edtDriveSearch.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEARCH) {
                val q = binding.edtDriveSearch.text.toString().trim()
                loadCurrentFolder(searchQuery = q.takeIf { it.isNotBlank() })
                true
            } else false
        }

        binding.btnDriveNewFolder.setOnClickListener { promptCreateFolder() }
        binding.btnDriveUpload.setOnClickListener {
            if (app.supabaseClient.session.value == null) {
                (activity as? MainActivity)?.openAccountLoginDialog(isStartupPrompt = false)
                return@setOnClickListener
            }
            uploadPicker.launch(arrayOf("*/*"))
        }

        binding.btnClearFinishedTransfers.setOnClickListener {
            viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
                app.database.transferDao().clearFinished()
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.database.transferDao().observeAll().collect { jobs ->
                transfersAdapter.submit(jobs)
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.supabaseClient.session.collect { sess ->
                if (_binding != null) {
                    binding.cardDriveAuthPrompt.visibility = if (sess == null) View.VISIBLE else View.GONE
                    loadCurrentFolder()
                }
            }
        }
    }

    private fun setupCategoryChips() {
        val pairs = listOf(
            null to binding.chipDriveAll,
            "video/" to binding.chipDriveVideos,
            "audio/" to binding.chipDriveMusic,
            "image/" to binding.chipDrivePhotos,
            "docs" to binding.chipDriveDocs,
        )
        for ((cat, btn) in pairs) {
            btn.setOnClickListener {
                activeCategoryFilter = cat
                pairs.forEach { (k, b) ->
                    b.alpha = if (k == activeCategoryFilter) 1.0f else 0.55f
                }
                loadCurrentFolder()
            }
        }
        pairs.forEach { (k, b) -> b.alpha = if (k == null) 1.0f else 0.55f }
    }

    private fun renderQuotaUi(q: com.mastercloud.car.core.api.CloudQuota) {
        val total = q.totalQuotaBytes.coerceAtLeast(0L)
        val used = q.usedStorageBytes.coerceAtLeast(0L)
        if (total > 0L) {
            val pct = Formatters.percent(used, total).coerceIn(0, 100)
            val freeBytes = (total - used).coerceAtLeast(0L)
            binding.progressDriveQuota.progress = pct
            binding.txtDriveQuotaTierBadge.text = "${Formatters.formatBytes(total)} Vault · ${q.tier.uppercase()}"
            binding.txtDriveQuota.text =
                "${Formatters.formatBytes(used)} used of ${Formatters.formatBytes(total)} ($pct%) · ${Formatters.formatBytes(freeBytes)} free"
        } else {
            binding.progressDriveQuota.progress = 0
            binding.txtDriveQuotaTierBadge.text = "Quota: ${q.tier}"
            binding.txtDriveQuota.text = "Backend returned ${Formatters.formatBytes(used)} used (${q.source})"
        }
    }

    private fun loadCurrentFolder(searchQuery: String? = null) {
        val (currentFolderId, _) = folderStack.last()
        binding.txtDriveBreadcrumb.text = when {
            showingOfflineCache -> "Offline Cache (USB / Internal)"
            activeCategoryFilter == "video/" -> "Drive · Videos"
            activeCategoryFilter == "audio/" -> "Drive · Music"
            activeCategoryFilter == "image/" -> "Drive · Photos"
            activeCategoryFilter == "docs" -> "Drive · Documents"
            else -> folderStack.joinToString(" / ") { it.second }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            if (showingOfflineCache || app.settingsStore.current.offlineMode || app.supabaseClient.session.value == null) {
                loadOfflineFilesDirectly()
                if (app.supabaseClient.session.value == null) {
                    binding.progressDriveQuota.progress = 0
                    binding.txtDriveQuotaTierBadge.text = "1 TB / 10 TB Cloud Plans"
                    binding.txtDriveQuota.text = "Not signed in · Tap 'Sign In / Google' to access your real cloud quota & files"
                } else if (app.settingsStore.current.offlineMode) {
                    binding.txtDriveQuotaTierBadge.text = "OFFLINE CACHE"
                    binding.txtDriveQuota.text = "Offline Mode active · Showing locally cached Drive files"
                }
                return@launch
            }

            // Instant 0ms populate from Turbo Snapshot Cache if viewing root unfiltered
            if (currentFolderId == null && searchQuery == null && activeCategoryFilter == null) {
                app.turboEngine.cachedQuota?.let { renderQuotaUi(it) }
                if (app.turboEngine.cachedRootFolders.isNotEmpty() || app.turboEngine.cachedRootFiles.isNotEmpty()) {
                    val instant = mutableListOf<DriveEntry>()
                    app.turboEngine.cachedRootFolders.forEach { instant.add(DriveEntry.FolderEntry(it)) }
                    app.turboEngine.cachedRootFiles.forEach { instant.add(DriveEntry.FileEntry(it)) }
                    entriesAdapter.submit(instant)
                    binding.txtDriveEmpty.visibility = View.GONE
                }
            }

            // Load real cloud quota + folders + files from Supabase backend
            val quotaRes = app.supabaseClient.fetchStorageQuota()
            val foldersRes = if (searchQuery == null && activeCategoryFilter == null) {
                app.supabaseClient.listFolders(currentFolderId)
            } else {
                ApiResult.Ok(emptyList())
            }
            val filesRes = when (activeCategoryFilter) {
                "video/", "audio/", "image/" -> app.supabaseClient.listMediaFiles(activeCategoryFilter)
                "docs" -> app.supabaseClient.listMediaFiles(null)
                else -> app.supabaseClient.listFiles(currentFolderId, queryText = searchQuery)
            }

            if (_binding == null) return@launch

            when (quotaRes) {
                is ApiResult.Ok -> {
                    app.turboEngine.cachedQuota = quotaRes.value
                    renderQuotaUi(quotaRes.value)
                }
                is ApiResult.Err -> {
                    binding.txtDriveQuotaTierBadge.text = "Quota Unavailable"
                    binding.txtDriveQuota.text = "Quota error: ${quotaRes.message}"
                }
            }

            val entries = mutableListOf<DriveEntry>()
            if (foldersRes is ApiResult.Ok) {
                if (currentFolderId == null && searchQuery == null && activeCategoryFilter == null) {
                    app.turboEngine.cachedRootFolders = foldersRes.value
                }
                foldersRes.value.forEach { entries.add(DriveEntry.FolderEntry(it)) }
            }
            if (filesRes is ApiResult.Ok) {
                val filteredFiles = if (activeCategoryFilter == "docs") {
                    filesRes.value.filter { f ->
                        !f.mimeType.startsWith("video/") && !f.mimeType.startsWith("audio/") && !f.mimeType.startsWith("image/")
                    }
                } else {
                    filesRes.value
                }
                if (currentFolderId == null && searchQuery == null && activeCategoryFilter == null) {
                    app.turboEngine.cachedRootFiles = filteredFiles
                    app.turboEngine.updateCachedCounts()
                }
                filteredFiles.forEach { entries.add(DriveEntry.FileEntry(it)) }
            } else if (filesRes is ApiResult.Err) {
                Toast.makeText(requireContext(), filesRes.message, Toast.LENGTH_SHORT).show()
            }

            entriesAdapter.submit(entries)
            binding.txtDriveEmpty.visibility = if (entries.isEmpty()) View.VISIBLE else View.GONE
        }
    }

    private fun loadOfflineFilesDirectly() {
        viewLifecycleOwner.lifecycleScope.launch {
            app.database.offlineFileDao().observeAll().collect { list ->
                if (_binding == null) return@collect
                if (showingOfflineCache || app.settingsStore.current.offlineMode || app.supabaseClient.session.value == null) {
                    val entries = list.map { DriveEntry.OfflineEntry(it) }
                    entriesAdapter.submit(entries)
                    binding.txtDriveEmpty.visibility = if (entries.isEmpty()) View.VISIBLE else View.GONE
                }
            }
        }
    }

    private fun handlePrimaryAction(entry: DriveEntry) {
        when (entry) {
            is DriveEntry.FolderEntry -> {
                folderStack.add(entry.folder.id to entry.folder.name)
                loadCurrentFolder()
            }
            is DriveEntry.FileEntry -> {
                val f = entry.file
                val lower = f.name.lowercase()
                val isVideo = f.mimeType.startsWith("video/") || lower.endsWith(".mp4") || lower.endsWith(".mkv") || lower.endsWith(".webm") || lower.endsWith(".mov") || lower.endsWith(".avi")
                val isAudio = f.mimeType.startsWith("audio/") || lower.endsWith(".mp3") || lower.endsWith(".flac") || lower.endsWith(".m4a") || lower.endsWith(".wav") || lower.endsWith(".ogg")

                if (isVideo || isAudio) {
                    viewLifecycleOwner.lifecycleScope.launch {
                        val resolved = app.supabaseClient.resolvePlayableStreamUrl(f)
                        if (resolved == null) {
                            Toast.makeText(requireContext(), "Unable to resolve stream URL for ${f.name}", Toast.LENGTH_SHORT).show()
                            return@launch
                        }
                        if (isVideo) {
                            (activity as? MainActivity)?.openVideoPlayerWithMedia(resolved.first, f.name, "CLOUD", resolved.second)
                        } else {
                            val track = AudioTrackItem(
                                id = "drive:${f.id}",
                                title = f.name.substringBeforeLast('.'),
                                artist = "Master Drive Cloud",
                                album = "Cloud Library",
                                sourceType = "DRIVE",
                                uriOrUrl = resolved.first,
                                durationMs = 0L,
                                mimeType = f.mimeType,
                                headers = resolved.second
                            )
                            MasterPlayService.playQueue(requireContext(), listOf(track), 0)
                            (activity as? MainActivity)?.navigateTo(MainActivity.TAB_PLAY)
                        }
                    }
                } else {
                    enqueueDownload(f)
                }
            }
            is DriveEntry.OfflineEntry -> {
                val o = entry.offline
                val lower = o.name.lowercase()
                when {
                    o.mimeType.startsWith("video/") || lower.endsWith(".mp4") || lower.endsWith(".mkv") -> {
                        (activity as? MainActivity)?.openVideoPlayerWithMedia(o.localCachePath, o.name, "OFFLINE")
                    }
                    o.mimeType.startsWith("audio/") || lower.endsWith(".mp3") || lower.endsWith(".m4a") -> {
                        val track = AudioTrackItem(
                            id = "offline:${o.remoteId}",
                            title = o.name.substringBeforeLast('.'),
                            artist = "Offline Cache",
                            album = if (o.cachedOnUsb) "USB Cache" else "Internal Cache",
                            sourceType = "LOCAL",
                            uriOrUrl = o.localCachePath,
                            durationMs = 0L,
                            mimeType = o.mimeType
                        )
                        MasterPlayService.playQueue(requireContext(), listOf(track), 0)
                        (activity as? MainActivity)?.navigateTo(MainActivity.TAB_PLAY)
                    }
                    else -> openLocalCachedFile(o)
                }
            }
        }
    }

    private fun showEntryActions(entry: DriveEntry) {
        when (entry) {
            is DriveEntry.FolderEntry -> {
                AlertDialog.Builder(requireContext())
                    .setTitle(entry.folder.name)
                    .setItems(arrayOf("Open Folder", "Delete Folder Permanently")) { _, which ->
                        if (which == 0) handlePrimaryAction(entry)
                        else confirmDeleteFolder(entry.folder)
                    }
                    .show()
            }
            is DriveEntry.FileEntry -> {
                val f = entry.file
                AlertDialog.Builder(requireContext())
                    .setTitle(f.name)
                    .setItems(
                        arrayOf(
                            "Download / Cache for Offline",
                            "Rename File",
                            "Move to Trash (Soft Delete)",
                            "Delete Permanently"
                        )
                    ) { _, which ->
                        when (which) {
                            0 -> enqueueDownload(f)
                            1 -> promptRenameFile(f)
                            2 -> confirmSoftDeleteFile(f)
                            3 -> confirmPermanentDeleteFile(f)
                        }
                    }
                    .show()
            }
            is DriveEntry.OfflineEntry -> {
                AlertDialog.Builder(requireContext())
                    .setTitle(entry.offline.name)
                    .setItems(arrayOf("Open / Play", "Remove from Offline Cache")) { _, which ->
                        if (which == 0) handlePrimaryAction(entry)
                        else {
                            viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
                                if (!entry.offline.localCachePath.startsWith("content://")) {
                                    runCatching { File(entry.offline.localCachePath).delete() }
                                }
                                app.database.offlineFileDao().deleteByRemoteId(entry.offline.remoteId)
                            }
                        }
                    }
                    .show()
            }
        }
    }

    private fun openLocalCachedFile(o: OfflineFileEntity) {
        try {
            val uri = if (o.localCachePath.startsWith("content://")) {
                Uri.parse(o.localCachePath)
            } else {
                FileProvider.getUriForFile(requireContext(), "${requireContext().packageName}.fileprovider", File(o.localCachePath))
            }
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, o.mimeType.ifBlank { "*/*" })
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            startActivity(intent)
        } catch (_: Throwable) {
            Toast.makeText(requireContext(), "Cached at: ${o.localCachePath}", Toast.LENGTH_LONG).show()
        }
    }

    private fun enqueueUploadFromUri(uri: Uri) {
        val resolver = requireContext().contentResolver
        var displayName = "upload_${System.currentTimeMillis()}"
        var sizeBytes = 0L
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE), null, null, null)?.use { c ->
            if (c.moveToFirst()) {
                c.getString(0)?.let { displayName = it }
                sizeBytes = c.getLong(1).coerceAtLeast(0L)
            }
        }
        val mime = resolver.getType(uri) ?: "application/octet-stream"
        val jobId = "up_${UUID.randomUUID()}"
        val parentId = folderStack.last().first

        viewLifecycleOwner.lifecycleScope.launch {
            app.database.transferDao().upsert(
                TransferJobEntity(
                    id = jobId,
                    direction = "UPLOAD",
                    fileName = displayName,
                    remoteFileId = null,
                    storagePath = null,
                    parentFolderId = parentId,
                    localUriOrPath = uri.toString(),
                    mimeType = mime,
                    bytesTransferred = 0L,
                    totalBytes = sizeBytes,
                    status = "QUEUED",
                    errorMessage = null,
                    attempts = 0,
                    createdAt = System.currentTimeMillis(),
                    updatedAt = System.currentTimeMillis(),
                )
            )
            TransferWorker.enqueue(requireContext(), jobId)
            Toast.makeText(requireContext(), "Queued upload: $displayName", Toast.LENGTH_SHORT).show()
        }
    }

    private fun enqueueDownload(file: CloudFile) {
        val jobId = "dl_${file.id}"
        viewLifecycleOwner.lifecycleScope.launch {
            app.database.transferDao().upsert(
                TransferJobEntity(
                    id = jobId,
                    direction = "OFFLINE_CACHE",
                    fileName = file.name,
                    remoteFileId = file.id,
                    storagePath = file.storagePath,
                    parentFolderId = file.parentFolderId,
                    localUriOrPath = "",
                    mimeType = file.mimeType,
                    bytesTransferred = 0L,
                    totalBytes = file.sizeBytes,
                    status = "QUEUED",
                    errorMessage = null,
                    attempts = 0,
                    createdAt = System.currentTimeMillis(),
                    updatedAt = System.currentTimeMillis(),
                )
            )
            TransferWorker.enqueue(requireContext(), jobId)
            Toast.makeText(requireContext(), "Queued offline download (Range resume enabled): ${file.name}", Toast.LENGTH_SHORT).show()
        }
    }

    private fun promptCreateFolder() {
        val input = EditText(requireContext()).apply { hint = "Folder name" }
        AlertDialog.Builder(requireContext())
            .setTitle("Create Cloud Folder")
            .setView(input)
            .setPositiveButton("Create") { _, _ ->
                val name = input.text.toString().trim()
                if (name.isNotBlank()) {
                    viewLifecycleOwner.lifecycleScope.launch {
                        when (val res = app.supabaseClient.createFolder(name, folderStack.last().first)) {
                            is ApiResult.Ok -> loadCurrentFolder()
                            is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun promptRenameFile(file: CloudFile) {
        val input = EditText(requireContext()).apply { setText(file.name) }
        AlertDialog.Builder(requireContext())
            .setTitle("Rename Cloud File")
            .setView(input)
            .setPositiveButton("Save") { _, _ ->
                val next = input.text.toString().trim()
                if (next.isNotBlank()) {
                    viewLifecycleOwner.lifecycleScope.launch {
                        when (val res = app.supabaseClient.renameFile(file.id, next)) {
                            is ApiResult.Ok -> loadCurrentFolder()
                            is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_SHORT).show()
                        }
                    }
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmSoftDeleteFile(file: CloudFile) {
        AlertDialog.Builder(requireContext())
            .setTitle("Move to Trash?")
            .setMessage("Move \"${file.name}\" to Cloud Trash?")
            .setPositiveButton("Move to Trash") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    app.supabaseClient.softDeleteFile(file.id)
                    loadCurrentFolder()
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmPermanentDeleteFile(file: CloudFile) {
        AlertDialog.Builder(requireContext())
            .setTitle("Permanently Delete Cloud File?")
            .setMessage("This permanently removes \"${file.name}\" from Master Cloud Storage.")
            .setPositiveButton("Delete") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    app.supabaseClient.permanentDeleteFile(file)
                    loadCurrentFolder()
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun confirmDeleteFolder(folder: CloudFolder) {
        AlertDialog.Builder(requireContext())
            .setTitle("Delete Folder Permanently?")
            .setMessage("Delete folder \"${folder.name}\" and its contents from Cloud Drive?")
            .setPositiveButton("Delete") { _, _ ->
                viewLifecycleOwner.lifecycleScope.launch {
                    app.supabaseClient.permanentDeleteFolder(folder.id)
                    loadCurrentFolder()
                }
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    override fun onDestroyView() {
        _binding = null
        super.onDestroyView()
    }
}

private class DriveEntriesAdapter(
    private val onPrimaryClick: (DriveEntry) -> Unit,
    private val onMoreClick: (DriveEntry) -> Unit,
) : RecyclerView.Adapter<DriveEntriesAdapter.VH>() {

    private val items = mutableListOf<DriveEntry>()

    fun submit(list: List<DriveEntry>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val badge: TextView = v.findViewById(R.id.txtEntryBadge)
        val name: TextView = v.findViewById(R.id.txtEntryName)
        val meta: TextView = v.findViewById(R.id.txtEntryMeta)
        val btnPrimary: MaterialButton = v.findViewById(R.id.btnEntryPrimary)
        val btnMore: MaterialButton = v.findViewById(R.id.btnEntryMore)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_drive_entry, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val entry = items[position]
        when (entry) {
            is DriveEntry.FolderEntry -> {
                holder.badge.text = "DIR"
                holder.name.text = entry.folder.name
                holder.meta.text = "Cloud Folder"
                holder.btnPrimary.text = "Open"
            }
            is DriveEntry.FileEntry -> {
                val f = entry.file
                val lower = f.name.lowercase()
                val isMedia = f.mimeType.startsWith("video/") || f.mimeType.startsWith("audio/") ||
                    lower.endsWith(".mp4") || lower.endsWith(".mkv") || lower.endsWith(".mp3")
                holder.badge.text = f.extension.uppercase().take(4).ifBlank { "FILE" }
                holder.name.text = f.name
                holder.meta.text = "${Formatters.formatBytes(f.sizeBytes)} · ${f.mimeType}"
                holder.btnPrimary.text = if (isMedia) "Stream" else "Cache"
            }
            is DriveEntry.OfflineEntry -> {
                val o = entry.offline
                holder.badge.text = if (o.cachedOnUsb) "USB" else "OFFL"
                holder.name.text = o.name
                holder.meta.text = "${Formatters.formatBytes(o.sizeBytes)} · Offline Cached"
                holder.btnPrimary.text = "Open"
            }
        }
        holder.btnPrimary.setOnClickListener { onPrimaryClick(entry) }
        holder.btnMore.setOnClickListener { onMoreClick(entry) }
        holder.itemView.setOnClickListener { onPrimaryClick(entry) }
    }
}

private class TransfersAdapter(
    private val onRetry: (TransferJobEntity) -> Unit,
) : RecyclerView.Adapter<TransfersAdapter.VH>() {

    private val items = mutableListOf<TransferJobEntity>()

    fun submit(list: List<TransferJobEntity>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val name: TextView = v.findViewById(R.id.txtTransferName)
        val status: TextView = v.findViewById(R.id.txtTransferStatus)
        val progress: ProgressBar = v.findViewById(R.id.progressTransfer)
        val bytes: TextView = v.findViewById(R.id.txtTransferBytes)
        val retry: TextView = v.findViewById(R.id.btnTransferRetry)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_transfer_job, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val j = items[position]
        holder.name.text = "${if (j.direction == "UPLOAD") "↑" else "↓"} ${j.fileName}"
        holder.status.text = j.status
        val pct = Formatters.percent(j.bytesTransferred, j.totalBytes)
        holder.progress.progress = pct
        holder.bytes.text = "${Formatters.formatBytes(j.bytesTransferred)} / ${Formatters.formatBytes(j.totalBytes)}"
        holder.retry.visibility = if (j.status == "FAILED" || j.status == "PAUSED") View.VISIBLE else View.GONE
        holder.retry.setOnClickListener { onRetry(j) }
    }
}
