package com.mastercloud.car.ui.gpu

import android.net.Uri
import android.os.Bundle
import android.provider.OpenableColumns
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.ArrayAdapter
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.google.android.material.button.MaterialButton
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.cache.CacheBucket
import com.mastercloud.car.core.data.GpuJobEntity
import com.mastercloud.car.core.security.SecureVault
import com.mastercloud.car.databinding.FragmentMasterGpuBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.util.UUID

class MasterGpuFragment : Fragment() {

    private var _binding: FragmentMasterGpuBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private var selectedSourceUri: Uri? = null
    private var selectedSourceName: String = ""
    private var pollLoopJob: Job? = null
    private lateinit var jobsAdapter: GpuJobsAdapter

    private val jobTypes = listOf(
        "video_transcode_1024x600" to "Video Transcode (1024x600 H.264)",
        "video_enhance" to "Video Enhance (Denoise + Sharpen)",
        "thumbnail_extract" to "Thumbnail Poster Extract (JPEG)",
        "image_process" to "Image Process (Resize + Enhance)",
        "media_convert_mp3" to "Media Convert (Extract MP3 320k)",
        "ai_gpu_inference" to "Remote GPU AI / CUDA Inference"
    )

    private val mediaPicker = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri != null) {
            selectedSourceUri = uri
            selectedSourceName = resolveName(uri)
            binding.txtGpuSelectedFile.text = "Selected: $selectedSourceName"
        }
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterGpuBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        binding.spinnerGpuJobType.adapter = ArrayAdapter(
            requireContext(),
            android.R.layout.simple_spinner_dropdown_item,
            jobTypes.map { it.second }
        )

        jobsAdapter = GpuJobsAdapter(
            onCancel = { job -> cancelJob(job) },
            onOpen = { job -> openOrCacheResult(job) }
        )
        binding.rvGpuJobs.layoutManager = LinearLayoutManager(requireContext())
        binding.rvGpuJobs.adapter = jobsAdapter

        binding.btnGpuConfig.setOnClickListener {
            (activity as? MainActivity)?.navigateTo(MainActivity.TAB_SETTINGS)
        }
        binding.btnGpuRefresh.setOnClickListener { probeGpu() }
        binding.btnGpuPickFile.setOnClickListener { mediaPicker.launch(arrayOf("*/*")) }
        binding.btnGpuSubmitJob.setOnClickListener { submitSelectedJob() }

        viewLifecycleOwner.lifecycleScope.launch {
            app.database.gpuJobDao().observeJobs().collect { list ->
                jobsAdapter.submit(list)
            }
        }

        probeGpu()
        startReconnectPollLoop()
    }

    private fun probeGpu() {
        viewLifecycleOwner.lifecycleScope.launch {
            binding.txtGpuHeaderStatus.text = "Connecting to remote GPU service..."
            val stats = app.gatewayClient.fetchGpuStatus()
            if (_binding == null) return@launch

            if (stats.online) {
                val totalGb = String.format("%.2f", stats.vramTotalMb / 1024.0)
                val usedGb = String.format("%.2f", stats.vramUsedMb / 1024.0)
                val freeGb = String.format("%.2f", stats.vramFreeMb / 1024.0)
                binding.txtGpuHeaderStatus.text = "ONLINE · ${stats.gpuName} · Latency ${stats.latencyMs} ms"
                binding.txtGpuHardwareDetails.text = buildString {
                    appendLine("GPU Model: ${stats.gpuName}")
                    appendLine("VRAM: $usedGb GB used / $totalGb GB total ($freeGb GB free)")
                    appendLine("32GB+ VRAM Capability: ${if (stats.meets32GbTarget) "YES" else "NO (Actual reported: $totalGb GB)"}")
                    appendLine("RTX 3090-Class (>=24GB): ${if (stats.isRtx3090Class) "YES" else "NO"}")
                    appendLine("GPU Utilization: ${stats.gpuUtilPct.toInt()}% | Temp: ${stats.gpuTempC?.let { "${it.toInt()}°C" } ?: "N/A"}")
                    appendLine("Driver: ${stats.driverVersion} | Network Latency: ${stats.latencyMs} ms")
                    appendLine("FFmpeg Encoders: ${if (stats.encoders.isNotEmpty()) stats.encoders.joinToString(", ") else if (stats.ffmpegAvailable) "Software encoders" else "Unavailable"}")
                    append("Note: ${stats.statusNote}")
                }
            } else {
                binding.txtGpuHeaderStatus.text = "OFFLINE · App remains usable locally"
                binding.txtGpuHardwareDetails.text = buildString {
                    appendLine("Status: Remote GPU Server Unavailable")
                    appendLine("Reason: ${stats.statusNote}")
                    appendLine("Reminder: Never simulating fake local GPU or 32GB VRAM.")
                    append("Run `npm run car:gateway` on your host/GPU server and configure the URL in System.")
                }
            }
        }
    }

    private fun submitSelectedJob() {
        val jobPair = jobTypes[binding.spinnerGpuJobType.selectedItemPosition]
        val jobType = jobPair.first
        val urlOrPrompt = binding.edtGpuCloudUrlOrPrompt.text.toString().trim()
        val uri = selectedSourceUri

        if (uri == null && urlOrPrompt.isBlank()) {
            Toast.makeText(requireContext(), "Pick a media file or enter a URL / prompt.", Toast.LENGTH_SHORT).show()
            return
        }

        binding.btnGpuSubmitJob.isEnabled = false
        viewLifecycleOwner.lifecycleScope.launch {
            // Stage selected SAF file into bounded TEMP_PROCESSING cache before multipart upload
            var stagedFile: File? = null
            if (uri != null) {
                stagedFile = withContext(Dispatchers.IO) {
                    val tempDir = app.cacheManager.getBucketDir(CacheBucket.TEMP_PROCESSING)
                    val safeName = app.cacheManager.sanitizeFileName(selectedSourceName.ifBlank { "media_input" })
                    val target = File(tempDir, safeName)
                    requireContext().contentResolver.openInputStream(uri)?.use { input ->
                        target.outputStream().use { out -> input.copyTo(out) }
                    }
                    target
                }
            }

            val options = JSONObject().apply {
                put("targetWidth", 1024)
                put("targetHeight", 600)
                if (jobType == "ai_gpu_inference") put("prompt", urlOrPrompt)
            }

            val sourceUrl = if (jobType != "ai_gpu_inference" && urlOrPrompt.startsWith("http")) urlOrPrompt else null
            val res = app.gatewayClient.submitGpuJob(jobType, stagedFile, sourceUrl, options)
            stagedFile?.delete()
            if (_binding == null) return@launch
            binding.btnGpuSubmitJob.isEnabled = true

            when (res) {
                is ApiResult.Ok -> {
                    val j = res.value
                    app.database.gpuJobDao().upsert(
                        GpuJobEntity(
                            id = UUID.randomUUID().toString(),
                            remoteJobId = j.jobId,
                            jobType = j.jobType,
                            fileName = selectedSourceName.ifBlank { urlOrPrompt.take(32) },
                            status = j.status.uppercase(),
                            progressPct = j.progressPct,
                            gpuUsed = j.gpuUsed,
                            outputUrl = j.outputUrl,
                            localOutputPath = null,
                            errorMessage = j.error,
                            createdAt = System.currentTimeMillis(),
                            updatedAt = System.currentTimeMillis()
                        )
                    )
                    Toast.makeText(requireContext(), "Remote GPU job queued (${j.jobId})", Toast.LENGTH_SHORT).show()
                }
                is ApiResult.Err -> {
                    Toast.makeText(requireContext(), res.message, Toast.LENGTH_LONG).show()
                }
            }
        }
    }

    private fun startReconnectPollLoop() {
        pollLoopJob?.cancel()
        pollLoopJob = viewLifecycleOwner.lifecycleScope.launch {
            while (isActive) {
                val currentList = jobsAdapter.currentItems().filter {
                    it.remoteJobId != null && (it.status == "QUEUED" || it.status == "RUNNING")
                }
                for (job in currentList) {
                    val remoteId = job.remoteJobId ?: continue
                    val pollRes = app.gatewayClient.pollGpuJob(remoteId)
                    if (pollRes is ApiResult.Ok) {
                        val r = pollRes.value
                        app.database.gpuJobDao().upsert(
                            job.copy(
                                status = r.status.uppercase(),
                                progressPct = r.progressPct,
                                gpuUsed = r.gpuUsed ?: job.gpuUsed,
                                outputUrl = r.outputUrl ?: job.outputUrl,
                                errorMessage = r.error,
                                updatedAt = System.currentTimeMillis()
                            )
                        )
                    }
                }
                delay(1800L)
            }
        }
    }

    private fun cancelJob(job: GpuJobEntity) {
        val remoteId = job.remoteJobId ?: return
        viewLifecycleOwner.lifecycleScope.launch {
            app.gatewayClient.cancelGpuJob(remoteId)
            app.database.gpuJobDao().upsert(job.copy(status = "CANCELLED", updatedAt = System.currentTimeMillis()))
        }
    }

    private fun openOrCacheResult(job: GpuJobEntity) {
        val outUrl = job.outputUrl ?: return
        val act = activity as? MainActivity ?: return
        val tok = app.secureVault.getString(SecureVault.KEY_GATEWAY_TOKEN)
            ?: app.secureVault.getString(SecureVault.KEY_ACCESS_TOKEN)
        val headers = if (!tok.isNullOrBlank()) mapOf("Authorization" to "Bearer $tok") else emptyMap()

        if (job.jobType.startsWith("video_")) {
            act.openVideoPlayerWithMedia(outUrl, "GPU_${job.fileName}", "CLOUD", headers)
        } else {
            // Download processed artifact into USB / internal cache
            viewLifecycleOwner.lifecycleScope.launch {
                val savedPath = withContext(Dispatchers.IO) {
                    runCatching {
                        val reqBuilder = Request.Builder().url(outUrl).get()
                        headers.forEach { (k, v) -> reqBuilder.header(k, v) }
                        app.gatewayClient.http.newCall(reqBuilder.build()).execute().use { resp ->
                            if (!resp.isSuccessful) return@use null
                            val outName = "gpu_${job.jobIdSuffix()}_${outUrl.substringAfterLast('/')}"
                            val (path, _) = app.cacheManager.writeToCache(
                                CacheBucket.OFFLINE_DRIVE,
                                outName,
                                resp.header("Content-Type") ?: "application/octet-stream"
                            ) { out ->
                                resp.body?.byteStream()?.copyTo(out)
                            }
                            path
                        }
                    }.getOrNull()
                }
                if (savedPath != null) {
                    app.database.gpuJobDao().upsert(job.copy(localOutputPath = savedPath, updatedAt = System.currentTimeMillis()))
                    Toast.makeText(requireContext(), "Saved GPU output to cache: $savedPath", Toast.LENGTH_LONG).show()
                } else {
                    Toast.makeText(requireContext(), "Failed to download GPU output", Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun GpuJobEntity.jobIdSuffix(): String = id.take(6)

    private fun resolveName(uri: Uri): String {
        requireContext().contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
            if (c.moveToFirst()) return c.getString(0) ?: "media_file"
        }
        return uri.lastPathSegment ?: "media_file"
    }

    override fun onDestroyView() {
        pollLoopJob?.cancel()
        _binding = null
        super.onDestroyView()
    }
}

private class GpuJobsAdapter(
    private val onCancel: (GpuJobEntity) -> Unit,
    private val onOpen: (GpuJobEntity) -> Unit,
) : RecyclerView.Adapter<GpuJobsAdapter.VH>() {

    private val items = mutableListOf<GpuJobEntity>()

    fun submit(list: List<GpuJobEntity>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    fun currentItems(): List<GpuJobEntity> = items.toList()

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val title: TextView = v.findViewById(R.id.txtGpuJobTitle)
        val status: TextView = v.findViewById(R.id.txtGpuJobStatus)
        val progress: ProgressBar = v.findViewById(R.id.progressGpuJob)
        val meta: TextView = v.findViewById(R.id.txtGpuJobMeta)
        val btnCancel: MaterialButton = v.findViewById(R.id.btnGpuJobCancel)
        val btnOpen: MaterialButton = v.findViewById(R.id.btnGpuJobPlayOrOpen)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_gpu_job, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val j = items[position]
        holder.title.text = "${j.jobType} · ${j.fileName}"
        holder.status.text = "${j.status} ${j.progressPct}%"
        holder.progress.progress = j.progressPct
        holder.meta.text = buildString {
            append("GPU: ${j.gpuUsed ?: "Pending"}")
            if (!j.errorMessage.isNullOrBlank()) append(" · Err: ${j.errorMessage}")
            if (!j.localOutputPath.isNullOrBlank()) append(" · Cached")
        }
        val active = j.status == "QUEUED" || j.status == "RUNNING"
        holder.btnCancel.visibility = if (active) View.VISIBLE else View.GONE
        holder.btnOpen.visibility = if (j.status == "COMPLETED" && !j.outputUrl.isNullOrBlank()) View.VISIBLE else View.GONE
        holder.btnCancel.setOnClickListener { onCancel(j) }
        holder.btnOpen.setOnClickListener { onOpen(j) }
    }
}
