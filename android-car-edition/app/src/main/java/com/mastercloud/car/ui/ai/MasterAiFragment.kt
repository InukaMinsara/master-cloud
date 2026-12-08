package com.mastercloud.car.ui.ai

import android.app.Activity
import android.content.Intent
import android.os.Bundle
import android.provider.OpenableColumns
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.inputmethod.EditorInfo
import android.widget.ArrayAdapter
import android.widget.TextView
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.api.CloudAiModel
import com.mastercloud.car.core.data.AiConversationEntity
import com.mastercloud.car.core.data.AiMessageEntity
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentMasterAiBinding
import com.mastercloud.car.playback.PlaybackHub
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.Call
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale
import java.util.UUID

class MasterAiFragment : Fragment(), TextToSpeech.OnInitListener {

    private var _binding: FragmentMasterAiBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private var activeConvId: String = "conv_default"
    private var availableModels: List<CloudAiModel> = emptyList()
    private var attachedFileName: String? = null
    private var attachedFileSnippet: String? = null
    private var activeCall: Call? = null
    private var streamingJob: Job? = null
    private var isStreaming = false

    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private lateinit var convAdapter: ConversationsAdapter
    private lateinit var msgAdapter: MessagesAdapter

    private val speechLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        if (res.resultCode == Activity.RESULT_OK) {
            val spoken = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull()
            if (!spoken.isNullOrBlank()) {
                binding.edtAiPrompt.setText(spoken)
                sendMessage()
            }
        }
    }

    private val fileAttachLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        viewLifecycleOwner.lifecycleScope.launch {
            val loaded = withContext(Dispatchers.IO) {
                var name = "attached_file"
                requireContext().contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst()) name = c.getString(0) ?: name
                }
                val maxChars = if (app.settingsStore.current.lowDataMode) 12_000 else 32_000
                val text = requireContext().contentResolver.openInputStream(uri)?.use { stream ->
                    val bytes = stream.readNBytes(maxChars)
                    // Check printable text ratio so binary files are safely rejected
                    val str = String(bytes, Charsets.UTF_8)
                    val nonPrint = str.count { it.code < 9 || (it.code in 14..31) }
                    if (nonPrint > str.length / 8) null else str
                }
                name to text
            }
            if (loaded.second == null) {
                Toast.makeText(requireContext(), "Selected file appears binary; attach text/code/log/SRT/JSON/CSV for analysis.", Toast.LENGTH_LONG).show()
                return@launch
            }
            attachedFileName = loaded.first
            attachedFileSnippet = loaded.second
            binding.layoutAiSubBar.visibility = View.VISIBLE
            binding.txtAiAttachment.text = "Attached (${loaded.first}, ${loaded.second?.length ?: 0} chars)"
        }
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentMasterAiBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        tts = runCatching { TextToSpeech(requireContext().applicationContext, this) }.getOrNull()

        convAdapter = ConversationsAdapter(
            onSelect = { conv -> selectConversation(conv.id) },
            onDelete = { conv -> deleteConversation(conv) }
        )
        msgAdapter = MessagesAdapter { text -> speakText(text) }

        binding.rvAiConversations.layoutManager = LinearLayoutManager(requireContext())
        binding.rvAiConversations.setHasFixedSize(true)
        binding.rvAiConversations.adapter = convAdapter

        binding.rvAiMessages.layoutManager = LinearLayoutManager(requireContext()).apply {
            stackFromEnd = true
        }
        binding.rvAiMessages.setItemViewCacheSize(14)
        binding.rvAiMessages.adapter = msgAdapter

        binding.chipAiTrip.setOnClickListener {
            binding.edtAiPrompt.setText("Give me a quick 3-point checklist for a safe long highway drive.")
            sendMessage()
        }
        binding.chipAiDiag.setOnClickListener {
            val snap = app.resourceMonitor.captureSnapshot()
            binding.edtAiPrompt.setText(
                "Advise how to keep my Android ${snap.androidRelease} head unit (${Formatters.formatBytes(snap.totalRamBytes)} RAM, ${Formatters.formatBytes(snap.availRamBytes)} free) fast and responsive."
            )
            sendMessage()
        }
        binding.chipAiMedia.setOnClickListener {
            val trk = com.mastercloud.car.playback.PlaybackHub.state.value.currentTrack
            val prompt = if (trk != null) {
                "Tell me briefly about the artist or genre of '${trk.title}' by ${trk.artist}."
            } else {
                "Suggest 3 relaxing music genres for night driving."
            }
            binding.edtAiPrompt.setText(prompt)
            sendMessage()
        }
        binding.chipAiGpu.setOnClickListener {
            binding.edtAiPrompt.setText("What optimal resolution, bitrate and H.264 settings should MASTER GPU use for a 1024x600 car display?")
            sendMessage()
        }

        binding.btnAiNewChat.setOnClickListener { createNewConversation() }
        binding.btnAiRefreshModels.setOnClickListener { loadCloudModels() }
        binding.btnAiAttachFile.setOnClickListener { fileAttachLauncher.launch(arrayOf("*/*")) }
        binding.btnAiClearAttachment.setOnClickListener {
            attachedFileName = null
            attachedFileSnippet = null
            binding.layoutAiSubBar.visibility = View.GONE
        }

        binding.btnAiTtsToggle.setOnClickListener {
            val next = !app.settingsStore.current.ttsEnabled
            app.settingsStore.update { it.copy(ttsEnabled = next) }
            if (!next) runCatching { tts?.stop() }
        }

        binding.btnAiLowDataToggle.setOnClickListener {
            val next = !app.settingsStore.current.lowDataMode
            app.settingsStore.update { it.copy(lowDataMode = next) }
        }

        binding.btnAiVoiceInput.setOnClickListener { startVoiceRecognition() }

        binding.btnAiSendOrStop.setOnClickListener {
            if (isStreaming) stopStreaming() else sendMessage()
        }

        binding.edtAiPrompt.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_SEND) {
                if (!isStreaming) sendMessage()
                true
            } else false
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.settingsStore.settings.collect { s ->
                binding.btnAiTtsToggle.text = if (s.ttsEnabled) "TTS: ON" else "TTS: OFF"
                binding.btnAiLowDataToggle.text = if (s.lowDataMode) "Low-Data: ON" else "Low-Data: OFF"
            }
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.database.aiDao().observeConversations().collect { list ->
                if (list.isEmpty()) {
                    ensureInitialConversation()
                } else {
                    if (list.none { it.id == activeConvId }) {
                        activeConvId = list.first().id
                        observeMessagesForActive()
                    }
                    convAdapter.submit(list, activeConvId)
                }
            }
        }

        observeMessagesForActive()
        loadCloudModels()
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            val r = tts?.setLanguage(Locale.US)
            ttsReady = r != TextToSpeech.LANG_MISSING_DATA && r != TextToSpeech.LANG_NOT_SUPPORTED
        }
    }

    private fun ensureInitialConversation() {
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            app.database.aiDao().upsertConversation(
                AiConversationEntity(
                    id = activeConvId,
                    title = "Car Assistant Session",
                    modelId = "",
                    createdAt = now,
                    updatedAt = now
                )
            )
        }
    }

    private fun createNewConversation() {
        val id = "conv_${UUID.randomUUID().toString().take(8)}"
        activeConvId = id
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val now = System.currentTimeMillis()
            app.database.aiDao().upsertConversation(
                AiConversationEntity(id, "New Drive Chat", "", now, now)
            )
        }
        observeMessagesForActive()
    }

    private fun selectConversation(convId: String) {
        activeConvId = convId
        convAdapter.setActive(convId)
        observeMessagesForActive()
    }

    private fun deleteConversation(conv: AiConversationEntity) {
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            app.database.aiDao().deleteMessagesForConversation(conv.id)
            app.database.aiDao().deleteConversation(conv.id)
        }
    }

    private var messagesObserverJob: Job? = null
    private fun observeMessagesForActive() {
        messagesObserverJob?.cancel()
        messagesObserverJob = viewLifecycleOwner.lifecycleScope.launch {
            app.database.aiDao().observeMessages(activeConvId).collect { msgs ->
                msgAdapter.submit(msgs)
                if (msgs.isNotEmpty()) {
                    binding.rvAiMessages.scrollToPosition(msgs.lastIndex)
                }
                val estTokens = msgs.sumOf { (it.content.length / 4).coerceAtLeast(1) }
                binding.txtAiContextInfo.text =
                    "Cloud Inference Only (Zero local 15B RAM load) · Context: ${msgs.size} msgs (~$estTokens tok)"
            }
        }
    }

    private fun loadCloudModels() {
        val cached = app.turboEngine.cachedAiModels
        if (cached.isNotEmpty()) {
            applyAiModelsToUi(cached)
        }
        viewLifecycleOwner.lifecycleScope.launch {
            if (cached.isEmpty()) binding.txtAiModelBadge.text = "Discovering real cloud models..."
            when (val res = app.gatewayClient.discoverAiModels()) {
                is ApiResult.Ok -> {
                    val active = res.value.filter { it.available }
                    app.turboEngine.cachedAiModels = active
                    app.turboEngine.updateCachedCounts()
                    if (_binding == null) return@launch
                    applyAiModelsToUi(active)
                }
                is ApiResult.Err -> {
                    if (cached.isNotEmpty() || _binding == null) return@launch
                    availableModels = emptyList()
                    binding.txtAiModelBadge.text = "Unavailable: ${res.message}"
                    binding.spinnerAiModels.adapter = ArrayAdapter(
                        requireContext(),
                        android.R.layout.simple_spinner_dropdown_item,
                        listOf("Unavailable (Offline / Unconfigured)")
                    )
                }
            }
        }
    }

    private fun applyAiModelsToUi(active: List<CloudAiModel>) {
        availableModels = active
        if (availableModels.isEmpty()) {
            binding.txtAiModelBadge.text = "0 active models reported"
            binding.spinnerAiModels.adapter = ArrayAdapter(
                requireContext(),
                android.R.layout.simple_spinner_dropdown_item,
                listOf("Unavailable")
            )
        } else {
            val has15b = availableModels.any { it.is15bTarget }
            binding.txtAiModelBadge.text = if (has15b) {
                "${availableModels.size} cloud model(s) · 15B+ ready"
            } else {
                "${availableModels.size} cloud model(s) connected"
            }
            binding.spinnerAiModels.adapter = ArrayAdapter(
                requireContext(),
                android.R.layout.simple_spinner_dropdown_item,
                availableModels.map { "${it.name} (${it.parameterTier})" }
            )
            val bestIdx = availableModels.indexOfFirst { it.is15bTarget }.takeIf { it >= 0 } ?: 0
            binding.spinnerAiModels.setSelection(bestIdx)
        }
    }

    private fun sendMessage() {
        val rawPrompt = binding.edtAiPrompt.text.toString().trim()
        if (rawPrompt.isBlank()) return

        if (availableModels.isEmpty()) {
            Toast.makeText(
                requireContext(),
                "No Cloud 15B / AI endpoint is connected. Configure Gateway or 15B endpoint in System tab.",
                Toast.LENGTH_LONG
            ).show()
            return
        }

        val selectedModel = availableModels.getOrNull(binding.spinnerAiModels.selectedItemPosition) ?: availableModels.first()
        val fullPrompt = if (!attachedFileSnippet.isNullOrBlank()) {
            "$rawPrompt\n\n[Attached File: $attachedFileName]\n```\n$attachedFileSnippet\n```"
        } else rawPrompt

        binding.edtAiPrompt.setText("")
        attachedFileName = null
        attachedFileSnippet = null
        binding.layoutAiSubBar.visibility = View.GONE

        val userMsgId = UUID.randomUUID().toString()
        val aiMsgId = UUID.randomUUID().toString()
        val now = System.currentTimeMillis()

        setStreamingState(true)
        streamingJob = viewLifecycleOwner.lifecycleScope.launch {
            // Save user message + placeholder assistant message in Room
            val historySnapshot = withContext(Dispatchers.IO) {
                app.database.aiDao().upsertMessage(
                    AiMessageEntity(userMsgId, activeConvId, "user", fullPrompt, null, 0L, now)
                )
                app.database.aiDao().upsertConversation(
                    AiConversationEntity(activeConvId, rawPrompt.take(36), selectedModel.id, now, now)
                )
                app.database.aiDao().getMessagesOnce(activeConvId)
            }

            // Sliding window context management (keeps memory & cellular bandwidth bounded)
            val lowData = app.settingsStore.current.lowDataMode
            val windowSize = if (lowData) 6 else 12
            val messagesJson = JSONArray().apply {
                put(
                    JSONObject().put("role", "system").put(
                        "content",
                        if (lowData) {
                            "You are MASTER AI Car Edition. Be concise and safe for driving."
                        } else {
                            "You are MASTER AI running on cloud infrastructure for MASTER CLOUD Car Edition. Be helpful, clear, and concise."
                        }
                    )
                )
                for (m in historySnapshot.takeLast(windowSize)) {
                    put(JSONObject().put("role", m.role).put("content", m.content.take(8000)))
                }
            }

            app.database.aiDao().upsertMessage(
                AiMessageEntity(aiMsgId, activeConvId, "assistant", "...", selectedModel.name, 0L, now + 1)
            )

            val buf = StringBuilder()
            var lastDbFlush = 0L
            val res = app.gatewayClient.streamAiChat(
                modelId = selectedModel.id,
                messagesJson = messagesJson,
                lowDataMode = lowData,
                onCallCreated = { call -> activeCall = call },
                onDelta = { delta ->
                    buf.append(delta)
                    val t = System.currentTimeMillis()
                    if (t - lastDbFlush > 180L) {
                        lastDbFlush = t
                        val partial = buf.toString()
                        kotlinx.coroutines.runBlocking(Dispatchers.IO) {
                            app.database.aiDao().upsertMessage(
                                AiMessageEntity(aiMsgId, activeConvId, "assistant", partial, selectedModel.name, 0L, now + 1)
                            )
                        }
                    }
                }
            )

            activeCall = null
            setStreamingState(false)

            when (res) {
                is ApiResult.Ok -> {
                    val finalText = res.value.first.ifBlank { buf.toString() }
                    app.database.aiDao().upsertMessage(
                        AiMessageEntity(aiMsgId, activeConvId, "assistant", finalText, selectedModel.name, res.value.second, now + 1)
                    )
                    if (app.settingsStore.current.ttsEnabled && !lowData) {
                        speakText(finalText.take(400))
                    }
                }
                is ApiResult.Err -> {
                    val recovered = if (buf.isNotEmpty()) {
                        "${buf}\n\n[Stream interrupted: ${res.message}]"
                    } else {
                        "[AI unavailable: ${res.message}]"
                    }
                    app.database.aiDao().upsertMessage(
                        AiMessageEntity(aiMsgId, activeConvId, "assistant", recovered, selectedModel.name, 0L, now + 1)
                    )
                }
            }
        }
    }

    private fun stopStreaming() {
        runCatching { activeCall?.cancel() }
        streamingJob?.cancel()
        setStreamingState(false)
    }

    private fun setStreamingState(streaming: Boolean) {
        isStreaming = streaming
        if (_binding != null) {
            binding.btnAiSendOrStop.text = if (streaming) "Stop" else "Send"
        }
    }

    private fun startVoiceRecognition() {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak to MASTER AI")
        }
        if (intent.resolveActivity(requireContext().packageManager) == null) {
            Toast.makeText(requireContext(), "Voice recognizer service unavailable on this head unit.", Toast.LENGTH_SHORT).show()
            return
        }
        speechLauncher.launch(intent)
    }

    private fun speakText(text: String) {
        if (!ttsReady) return
        val clean = text.replace(Regex("[`*_#>]"), " ").take(600)
        runCatching { tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, null, "mc_ai_${System.currentTimeMillis()}") }
    }

    override fun onDestroyView() {
        stopStreaming()
        runCatching { tts?.stop(); tts?.shutdown() }
        tts = null
        messagesObserverJob?.cancel()
        _binding = null
        super.onDestroyView()
    }
}

private class ConversationsAdapter(
    private val onSelect: (AiConversationEntity) -> Unit,
    private val onDelete: (AiConversationEntity) -> Unit,
) : RecyclerView.Adapter<ConversationsAdapter.VH>() {

    private val items = mutableListOf<AiConversationEntity>()
    private var activeId: String = ""

    fun submit(list: List<AiConversationEntity>, active: String) {
        items.clear()
        items.addAll(list)
        activeId = active
        notifyDataSetChanged()
    }

    fun setActive(active: String) {
        activeId = active
        notifyDataSetChanged()
    }

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val title: TextView = v.findViewById(R.id.txtConvTitle)
        val del: TextView = v.findViewById(R.id.btnConvDelete)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_ai_conversation, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val c = items[position]
        holder.title.text = c.title
        holder.itemView.isSelected = (c.id == activeId)
        holder.itemView.setOnClickListener { onSelect(c) }
        holder.del.setOnClickListener { onDelete(c) }
    }
}

private class MessagesAdapter(
    private val onSpeak: (String) -> Unit,
) : RecyclerView.Adapter<MessagesAdapter.VH>() {

    private val items = mutableListOf<AiMessageEntity>()

    fun submit(list: List<AiMessageEntity>) {
        items.clear()
        items.addAll(list)
        notifyDataSetChanged()
    }

    class VH(v: View) : RecyclerView.ViewHolder(v) {
        val role: TextView = v.findViewById(R.id.txtAiMsgRole)
        val meta: TextView = v.findViewById(R.id.txtAiMsgMeta)
        val speak: TextView = v.findViewById(R.id.btnAiSpeakMsg)
        val body: TextView = v.findViewById(R.id.txtAiMsgBody)
    }

    override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH {
        val v = LayoutInflater.from(parent.context).inflate(R.layout.item_ai_message, parent, false)
        return VH(v)
    }

    override fun getItemCount(): Int = items.size

    override fun onBindViewHolder(holder: VH, position: Int) {
        val m = items[position]
        val isUser = m.role == "user"
        holder.role.text = if (isUser) "DRIVER" else (m.modelUsed ?: "MASTER AI")
        holder.role.setTextColor(holder.itemView.context.getColor(if (isUser) R.color.accent_blue else R.color.accent_cyan))
        holder.meta.text = if (m.latencyMs > 0) "${m.latencyMs}ms" else ""
        holder.speak.visibility = if (isUser) View.GONE else View.VISIBLE
        holder.body.text = m.content
        holder.speak.setOnClickListener { onSpeak(m.content) }
    }
}
