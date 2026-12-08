package com.mastercloud.car.core.api

import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.recovery.CrashRecoveryManager
import com.mastercloud.car.core.security.SecureVault
import com.mastercloud.car.core.util.Formatters
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.Call
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.File
import java.io.InputStreamReader
import java.net.URLEncoder
import java.util.concurrent.TimeUnit

data class RemoteGpuStatus(
    val online: Boolean,
    val gpuName: String,
    val vramTotalMb: Double,
    val vramUsedMb: Double,
    val vramFreeMb: Double,
    val gpuUtilPct: Double,
    val gpuTempC: Double?,
    val driverVersion: String,
    val ffmpegAvailable: Boolean,
    val encoders: List<String>,
    val latencyMs: Long,
    val meets32GbTarget: Boolean,
    val isRtx3090Class: Boolean,
    val statusNote: String,
)

data class RemoteGpuJobStatus(
    val jobId: String,
    val jobType: String,
    val status: String, // queued, running, completed, failed, cancelled
    val progressPct: Int,
    val message: String,
    val gpuUsed: String?,
    val outputUrl: String?,
    val outputFileName: String?,
    val error: String?,
)

data class CloudAiModel(
    val id: String,
    val name: String,
    val category: String,
    val parameterTier: String,
    val contextLength: Int,
    val available: Boolean,
    val is15bTarget: Boolean,
)

data class OnlineAudioTrack(
    val id: String,
    val title: String,
    val artist: String,
    val album: String,
    val streamUrl: String,
    val durationSec: Int,
    val providerLabel: String,
)

class GatewayClient(
    private val settingsStore: AppSettingsStore,
    private val vault: SecureVault,
    private val logger: CrashRecoveryManager,
) {
    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(60, TimeUnit.SECONDS)
        .writeTimeout(90, TimeUnit.SECONDS)
        .build()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    private fun resolveGatewayUrl(): String? {
        val raw = settingsStore.current.gatewayUrl.trim().trimEnd('/')
        if (raw.isBlank()) return null
        if (raw.startsWith("https://")) return raw
        if (Formatters.isPrivateOrLocalUrl(raw)) return raw
        // Security check: refuse sending bearer/JWT tokens over cleartext public internet
        logger.log("WARN", "GatewaySecurity", "Rejected insecure non-HTTPS public gateway URL: $raw")
        return null
    }

    private fun authTokenHeader(): String? {
        val gwTok = vault.getString(SecureVault.KEY_GATEWAY_TOKEN)
        if (!gwTok.isNullOrBlank()) return "Bearer $gwTok"
        val sbTok = vault.getString(SecureVault.KEY_ACCESS_TOKEN)
        if (!sbTok.isNullOrBlank()) return "Bearer $sbTok"
        return null
    }

    private fun Request.Builder.withGatewayAuth(): Request.Builder {
        authTokenHeader()?.let { header("Authorization", it) }
        return this
    }

    suspend fun checkGatewayHealth(): Pair<Boolean, Long?> = withContext(Dispatchers.IO) {
        val url = resolveGatewayUrl() ?: return@withContext false to null
        if (settingsStore.current.offlineMode) return@withContext false to null
        val start = System.currentTimeMillis()
        try {
            val req = Request.Builder().url("$url/api/car/health").withGatewayAuth().get().build()
            http.newCall(req).execute().use { resp ->
                val rtt = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                if (resp.isSuccessful) return@withContext true to rtt
            }
            // Fallback check for existing Master Cloud vGPU worker (/health)
            val req2 = Request.Builder().url("$url/health").withGatewayAuth().get().build()
            http.newCall(req2).execute().use { resp ->
                val rtt = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                return@withContext resp.isSuccessful to if (resp.isSuccessful) rtt else null
            }
        } catch (_: Throwable) {
            false to null
        }
    }

    suspend fun measureLatencyMs(): Long {
        val (ok, rtt) = checkGatewayHealth()
        return if (ok) rtt ?: 1L else -1L
    }

    suspend fun fetchGpuStatus(): RemoteGpuStatus = withContext(Dispatchers.IO) {
        val url = resolveGatewayUrl()
        if (url == null || settingsStore.current.offlineMode) {
            return@withContext offlineGpuStatus(
                if (settingsStore.current.offlineMode) "Offline Mode active" else "Configure HTTPS or LAN Gateway URL in System / GPU"
            )
        }
        val start = System.currentTimeMillis()
        // 1. Try Car Gateway endpoint /api/car/gpu/status
        try {
            val req = Request.Builder().url("$url/api/car/gpu/status").withGatewayAuth().get().build()
            http.newCall(req).execute().use { resp ->
                val rtt = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                if (resp.isSuccessful) {
                    val o = JSONObject(resp.body?.string().orEmpty())
                    val totalMb = o.optDouble("vramTotalMB", 0.0)
                    val gpuName = o.optString("gpuName", "Remote Compute Node")
                    val encArr = o.optJSONArray("encoders") ?: JSONArray()
                    val encoders = (0 until encArr.length()).map { encArr.getString(it) }
                    val vramGb = totalMb / 1024.0
                    val is32Gb = totalMb >= 31_744.0
                    val is3090Class = gpuName.contains("3090", true) || totalMb >= 23_552.0
                    val note = when {
                        !o.optBoolean("hasNvidiaGpu", false) -> "Connected CPU-only remote node (no NVIDIA GPU reported)"
                        is32Gb -> "32GB+ VRAM GPU verified (${String.format("%.1f", vramGb)} GB)"
                        is3090Class -> "RTX 3090-class 24GB VRAM verified (${String.format("%.1f", vramGb)} GB; note RTX 3090 provides 24GB, not 32GB)"
                        else -> "Real detected GPU: $gpuName (${String.format("%.1f", vramGb)} GB VRAM)"
                    }
                    return@withContext RemoteGpuStatus(
                        online = true,
                        gpuName = gpuName,
                        vramTotalMb = totalMb,
                        vramUsedMb = o.optDouble("vramUsedMB", 0.0),
                        vramFreeMb = o.optDouble("vramFreeMB", 0.0),
                        gpuUtilPct = o.optDouble("gpuUtilPct", 0.0),
                        gpuTempC = if (o.isNull("gpuTempC")) null else o.optDouble("gpuTempC"),
                        driverVersion = o.optString("driverVersion", "Unknown"),
                        ffmpegAvailable = o.optBoolean("ffmpegAvailable", false),
                        encoders = encoders,
                        latencyMs = rtt,
                        meets32GbTarget = is32Gb,
                        isRtx3090Class = is3090Class,
                        statusNote = note,
                    )
                }
            }
        } catch (_: Throwable) {
        }

        // 2. Fallback: existing Master Cloud /stats or /health (master-50x-vgpu.mjs / colab launcher)
        try {
            val req = Request.Builder().url("$url/stats").withGatewayAuth().get().build()
            http.newCall(req).execute().use { resp ->
                val rtt = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                if (resp.isSuccessful) {
                    val o = JSONObject(resp.body?.string().orEmpty())
                    val totalMb = o.optDouble("realVramTotalMB", o.optDouble("totalVramGB", 0.0) * 1024.0)
                    val gpuName = o.optString("realGpuName", o.optString("name", "Remote Worker"))
                    val tools = o.optJSONObject("localTools")?.optJSONObject("ffmpeg")
                    val encArr = tools?.optJSONArray("encoders") ?: JSONArray()
                    val encoders = (0 until encArr.length()).map { encArr.getString(it) }
                    return@withContext RemoteGpuStatus(
                        online = true,
                        gpuName = gpuName,
                        vramTotalMb = totalMb,
                        vramUsedMb = o.optDouble("realVramUsedMB", o.optDouble("usedVramGB", 0.0) * 1024.0),
                        vramFreeMb = o.optDouble("realVramFreeMB", o.optDouble("freeVramGB", 0.0) * 1024.0),
                        gpuUtilPct = o.optDouble("realGpuUtilPct", 0.0),
                        gpuTempC = if (o.isNull("realGpuTempC")) null else o.optDouble("realGpuTempC"),
                        driverVersion = o.optString("driverVersion", "Worker"),
                        ffmpegAvailable = tools?.optBoolean("installed", false) == true,
                        encoders = encoders,
                        latencyMs = rtt,
                        meets32GbTarget = totalMb >= 31_744.0,
                        isRtx3090Class = gpuName.contains("3090", true) || totalMb >= 23_552.0,
                        statusNote = "Connected via Master Cloud Compute Worker (/stats)",
                    )
                }
            }
        } catch (_: Throwable) {
        }

        offlineGpuStatus("Remote GPU server unreachable at $url")
    }

    suspend fun submitGpuJob(
        jobType: String,
        sourceFile: File?,
        sourceCloudUrl: String?,
        options: JSONObject,
    ): ApiResult<RemoteGpuJobStatus> = withContext(Dispatchers.IO) {
        val url = resolveGatewayUrl() ?: return@withContext ApiResult.Err("Gateway URL not configured")
        if (settingsStore.current.offlineMode) return@withContext ApiResult.Err("Offline Mode active")
        try {
            val multipart = MultipartBody.Builder().setType(MultipartBody.FORM)
                .addFormDataPart("jobType", jobType)
                .addFormDataPart("options", options.toString())
            if (!sourceCloudUrl.isNullOrBlank()) {
                multipart.addFormDataPart("sourceUrl", sourceCloudUrl)
            }
            if (sourceFile != null && sourceFile.exists()) {
                multipart.addFormDataPart(
                    "file",
                    sourceFile.name,
                    sourceFile.asRequestBody("application/octet-stream".toMediaType())
                )
            }
            val req = Request.Builder()
                .url("$url/api/car/gpu/jobs")
                .withGatewayAuth()
                .post(multipart.build())
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    return@withContext ApiResult.Err("GPU job submission failed (HTTP ${resp.code}): ${raw.take(200)}", resp.code)
                }
                ApiResult.Ok(parseGpuJob(JSONObject(raw), url))
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Failed to submit remote GPU job")
        }
    }

    suspend fun pollGpuJob(jobId: String): ApiResult<RemoteGpuJobStatus> = withContext(Dispatchers.IO) {
        val url = resolveGatewayUrl() ?: return@withContext ApiResult.Err("Gateway URL not configured")
        try {
            val req = Request.Builder().url("$url/api/car/gpu/jobs/${enc(jobId)}").withGatewayAuth().get().build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) return@withContext ApiResult.Err("HTTP ${resp.code}", resp.code)
                ApiResult.Ok(parseGpuJob(JSONObject(raw), url))
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Poll failed")
        }
    }

    suspend fun cancelGpuJob(jobId: String): Boolean = withContext(Dispatchers.IO) {
        val url = resolveGatewayUrl() ?: return@withContext false
        try {
            val req = Request.Builder().url("$url/api/car/gpu/jobs/${enc(jobId)}").withGatewayAuth().delete().build()
            http.newCall(req).execute().use { it.isSuccessful }
        } catch (_: Throwable) {
            false
        }
    }

    suspend fun discoverAiModels(): ApiResult<List<CloudAiModel>> = withContext(Dispatchers.IO) {
        if (settingsStore.current.offlineMode) return@withContext ApiResult.Err("Offline mode active")
        val direct15b = settingsStore.current.ai15bEndpointUrl.trim().trimEnd('/')
        if (direct15b.isNotBlank() && (direct15b.startsWith("https://") || Formatters.isPrivateOrLocalUrl(direct15b))) {
            // Query OpenAI-compatible /v1/models on direct 15B endpoint
            try {
                val tok = vault.getString(SecureVault.KEY_AI_15B_TOKEN)
                val reqBuilder = Request.Builder().url("$direct15b/models").get()
                if (!tok.isNullOrBlank()) reqBuilder.header("Authorization", "Bearer $tok")
                http.newCall(reqBuilder.build()).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val arr = JSONObject(resp.body?.string().orEmpty()).optJSONArray("data") ?: JSONArray()
                        val list = mutableListOf<CloudAiModel>()
                        for (i in 0 until arr.length()) {
                            val o = arr.getJSONObject(i)
                            val id = o.optString("id")
                            if (id.isNotBlank()) {
                                list.add(
                                    CloudAiModel(
                                        id = id,
                                        name = id,
                                        category = "15b-endpoint",
                                        parameterTier = if (id.contains("15b", true) || id.contains("14b", true)) "15B Class" else "Cloud Model",
                                        contextLength = o.optInt("context_length", 32768),
                                        available = true,
                                        is15bTarget = id.contains("15b", true) || id.contains("14b", true) || i == 0
                                    )
                                )
                            }
                        }
                        if (list.isNotEmpty()) return@withContext ApiResult.Ok(list)
                    }
                }
            } catch (_: Throwable) {
            }
        }

        val gw = resolveGatewayUrl() ?: return@withContext ApiResult.Err("No Car Gateway or 15B Cloud Endpoint configured")
        try {
            val req = Request.Builder().url("$gw/api/car/ai/models").withGatewayAuth().get().build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) return@withContext ApiResult.Err("AI model discovery HTTP ${resp.code}")
                val arr = JSONObject(raw).optJSONArray("models") ?: JSONArray()
                val out = mutableListOf<CloudAiModel>()
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    out.add(
                        CloudAiModel(
                            id = o.getString("id"),
                            name = o.optString("name", o.getString("id")),
                            category = o.optString("category", "general"),
                            parameterTier = o.optString("parameterTier", "Cloud"),
                            contextLength = o.optInt("contextLength", 32768),
                            available = o.optBoolean("available", true),
                            is15bTarget = o.optBoolean("is15bTarget", false),
                        )
                    )
                }
                ApiResult.Ok(out)
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Failed to connect to AI service")
        }
    }

    /**
     * Streams AI chat completions via SSE (`text/event-stream`) without buffering huge responses
     * in memory and with caller-provided Call handle for instant cancellation.
     */
    suspend fun streamAiChat(
        modelId: String,
        messagesJson: JSONArray,
        lowDataMode: Boolean,
        onCallCreated: (Call) -> Unit,
        onDelta: (chunk: String) -> Unit,
    ): ApiResult<Pair<String, Long>> = withContext(Dispatchers.IO) {
        if (settingsStore.current.offlineMode) return@withContext ApiResult.Err("Offline Mode enabled")

        val direct15b = settingsStore.current.ai15bEndpointUrl.trim().trimEnd('/')
        val gw = resolveGatewayUrl()
        val endpointUrl: String
        val authHeader: String?

        if (direct15b.isNotBlank() && (direct15b.startsWith("https://") || Formatters.isPrivateOrLocalUrl(direct15b))) {
            endpointUrl = "$direct15b/chat/completions"
            val tok = vault.getString(SecureVault.KEY_AI_15B_TOKEN)
            authHeader = if (!tok.isNullOrBlank()) "Bearer $tok" else null
        } else if (gw != null) {
            endpointUrl = "$gw/api/car/ai/chat"
            authHeader = authTokenHeader()
        } else {
            return@withContext ApiResult.Err("No Master AI Gateway or 15B Cloud Endpoint configured")
        }

        val payload = JSONObject()
            .put("model", modelId)
            .put("stream", true)
            .put("max_tokens", if (lowDataMode) 350 else 1200)
            .put("temperature", 0.6)
            .put("messages", messagesJson)

        val builder = Request.Builder()
            .url(endpointUrl)
            .header("Accept", "text/event-stream")
            .header("Content-Type", "application/json")
            .post(payload.toString().toRequestBody(jsonType))
        if (authHeader != null) builder.header("Authorization", authHeader)

        val start = System.currentTimeMillis()
        val call = http.newCall(builder.build())
        onCallCreated(call)

        try {
            call.execute().use { resp ->
                if (!resp.isSuccessful) {
                    val err = resp.body?.string().orEmpty()
                    return@withContext ApiResult.Err("AI service HTTP ${resp.code}: ${err.take(200)}", resp.code)
                }
                val contentType = resp.header("Content-Type").orEmpty()
                val body = resp.body ?: return@withContext ApiResult.Err("Empty AI stream")
                val accumulated = StringBuilder()

                if (contentType.contains("application/json", ignoreCase = true)) {
                    val obj = JSONObject(body.string())
                    val text = obj.optJSONArray("choices")
                        ?.optJSONObject(0)
                        ?.optJSONObject("message")
                        ?.optString("content")
                        ?: obj.optString("text")
                    if (text.isNotBlank()) {
                        accumulated.append(text)
                        onDelta(text)
                    }
                    return@withContext ApiResult.Ok(accumulated.toString() to (System.currentTimeMillis() - start))
                }

                BufferedReader(InputStreamReader(body.byteStream())).use { reader ->
                    while (true) {
                        val line = reader.readLine() ?: break
                        if (!line.startsWith("data:")) continue
                        val data = line.removePrefix("data:").trim()
                        if (data == "[DONE]") break
                        if (data.isBlank()) continue
                        try {
                            val obj = JSONObject(data)
                            val delta = obj.optJSONArray("choices")
                                ?.optJSONObject(0)
                                ?.optJSONObject("delta")
                                ?.optString("content")
                                ?: obj.optString("delta")
                            if (!delta.isNullOrEmpty()) {
                                accumulated.append(delta)
                                onDelta(delta)
                            }
                        } catch (_: Throwable) {
                        }
                    }
                }
                val elapsed = (System.currentTimeMillis() - start).coerceAtLeast(1L)
                ApiResult.Ok(accumulated.toString() to elapsed)
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Stream interrupted")
        }
    }

    suspend fun searchOnlineMusic(query: String, mood: String = ""): ApiResult<List<OnlineAudioTrack>> = withContext(Dispatchers.IO) {
        if (settingsStore.current.offlineMode) return@withContext ApiResult.Err("Offline Mode active")
        val gw = resolveGatewayUrl()
        val effectiveQ = query.ifBlank { mood }.ifBlank { "driving" }
        if (gw != null) {
            try {
                val url = if (query.isBlank() && mood.isNotBlank()) {
                    "$gw/api/car/play/discover?mood=${enc(mood)}"
                } else {
                    "$gw/api/car/play/search?q=${enc(effectiveQ)}"
                }
                val req = Request.Builder()
                    .url(url)
                    .withGatewayAuth()
                    .get()
                    .build()
                http.newCall(req).execute().use { resp ->
                    if (resp.isSuccessful) {
                        val arr = JSONObject(resp.body?.string().orEmpty()).optJSONArray("tracks") ?: JSONArray()
                        val list = mutableListOf<OnlineAudioTrack>()
                        for (i in 0 until arr.length()) {
                            val o = arr.getJSONObject(i)
                            val sUrl = o.optString("streamUrl")
                            if (sUrl.isNotBlank()) {
                                list.add(
                                    OnlineAudioTrack(
                                        id = o.optString("id", "gw-$i"),
                                        title = o.optString("title", "Stream"),
                                        artist = o.optString("artist", "Master Play"),
                                        album = o.optString("album", "Cloud Audio"),
                                        streamUrl = if (sUrl.startsWith("/")) "$gw$sUrl" else sUrl,
                                        durationSec = o.optInt("durationSec", 0),
                                        providerLabel = o.optString("providerLabel", "Gateway"),
                                    )
                                )
                            }
                        }
                        if (list.isNotEmpty()) return@withContext ApiResult.Ok(list)
                    }
                }
            } catch (_: Throwable) {
            }
        }

        // Direct open Audius + Radio-Browser fallback when Gateway isn't connected
        val combined = mutableListOf<OnlineAudioTrack>()
        runCatching {
            val audiusUrl = if (query.isBlank()) {
                "https://discoveryprovider.audius.co/v1/tracks/trending?limit=8&app_name=MasterCloud"
            } else {
                "https://discoveryprovider.audius.co/v1/tracks/search?query=${enc(effectiveQ)}&app_name=MasterCloud"
            }
            val aReq = Request.Builder().url(audiusUrl).header("User-Agent", "MasterCloudCar/1.0").get().build()
            http.newCall(aReq).execute().use { resp ->
                if (resp.isSuccessful) {
                    val data = JSONObject(resp.body?.string().orEmpty()).optJSONArray("data") ?: JSONArray()
                    for (i in 0 until minOf(data.length(), 8)) {
                        val o = data.getJSONObject(i)
                        val id = o.optString("id")
                        val title = o.optString("title").trim()
                        if (id.isNotBlank() && title.isNotBlank()) {
                            val user = o.optJSONObject("user")?.optString("name", "Audius Artist") ?: "Audius Artist"
                            combined.add(
                                OnlineAudioTrack(
                                    id = "audius:$id",
                                    title = title,
                                    artist = user.trim(),
                                    album = o.optString("genre", "Master Play").ifBlank { "Master Play" },
                                    streamUrl = "https://discoveryprovider.audius.co/v1/tracks/${enc(id)}/stream?app_name=MasterCloud",
                                    durationSec = o.optInt("duration", 0),
                                    providerLabel = "Audius",
                                )
                            )
                        }
                    }
                }
            }
        }

        try {
            val q = enc(effectiveQ)
            val req = Request.Builder()
                .url("https://de1.api.radio-browser.info/json/stations/search?name=$q&limit=12&hidebroken=true&order=votes&reverse=true")
                .header("User-Agent", "MasterCloudCar/1.0")
                .get()
                .build()
            http.newCall(req).execute().use { resp ->
                if (resp.isSuccessful) {
                    val arr = JSONArray(resp.body?.string().orEmpty())
                    for (i in 0 until arr.length()) {
                        val o = arr.getJSONObject(i)
                        val stream = o.optString("url_resolved").ifBlank { o.optString("url") }
                        if (stream.startsWith("https://") || stream.startsWith("http://")) {
                            combined.add(
                                OnlineAudioTrack(
                                    id = "radio:${o.optString("stationuuid", i.toString())}",
                                    title = o.optString("name", "Radio Station").trim(),
                                    artist = o.optString("country", "Internet Radio").trim(),
                                    album = o.optString("tags", "Live Stream").take(36),
                                    streamUrl = stream,
                                    durationSec = 0,
                                    providerLabel = "Live Radio"
                                )
                            )
                        }
                    }
                }
            }
        } catch (t: Throwable) {
            if (combined.isEmpty()) return@withContext ApiResult.Err(t.message ?: "Online music search unavailable")
        }
        if (combined.isNotEmpty()) ApiResult.Ok(combined) else ApiResult.Err("No online streams found")
    }

    suspend fun fetchLyrics(artist: String, title: String): String? = withContext(Dispatchers.IO) {
        if (settingsStore.current.offlineMode || title.isBlank()) return@withContext null
        val gw = resolveGatewayUrl()
        val url = if (gw != null) {
            "$gw/api/car/play/lyrics?artist=${enc(artist)}&title=${enc(title)}"
        } else {
            "https://lrclib.net/api/get?artist_name=${enc(artist)}&track_name=${enc(title)}"
        }
        try {
            val b = Request.Builder().url(url).header("User-Agent", "MasterCloudCar/1.0").get()
            if (gw != null) b.withGatewayAuth()
            http.newCall(b.build()).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext null
                val o = JSONObject(resp.body?.string().orEmpty())
                val synced = o.optString("syncedLyrics").takeIf { it.isNotBlank() && it != "null" }
                val plain = o.optString("plainLyrics").takeIf { it.isNotBlank() && it != "null" }
                synced ?: plain
            }
        } catch (_: Throwable) {
            null
        }
    }

    private fun parseGpuJob(o: JSONObject, baseUrl: String): RemoteGpuJobStatus {
        val rawOut = o.optString("outputUrl").takeIf { it.isNotBlank() && it != "null" }
        val fullOut = rawOut?.let { if (it.startsWith("/")) "$baseUrl$it" else it }
        return RemoteGpuJobStatus(
            jobId = o.getString("jobId"),
            jobType = o.optString("jobType", "transcode"),
            status = o.optString("status", "queued"),
            progressPct = o.optInt("progressPct", 0),
            message = o.optString("message", ""),
            gpuUsed = o.optString("gpuUsed").takeIf { it.isNotBlank() && it != "null" },
            outputUrl = fullOut,
            outputFileName = o.optString("outputFileName").takeIf { it.isNotBlank() && it != "null" },
            error = o.optString("error").takeIf { it.isNotBlank() && it != "null" },
        )
    }

    private fun offlineGpuStatus(note: String) = RemoteGpuStatus(
        online = false,
        gpuName = "Unavailable (Offline)",
        vramTotalMb = 0.0,
        vramUsedMb = 0.0,
        vramFreeMb = 0.0,
        gpuUtilPct = 0.0,
        gpuTempC = null,
        driverVersion = "N/A",
        ffmpegAvailable = false,
        encoders = emptyList(),
        latencyMs = 0L,
        meets32GbTarget = false,
        isRtx3090Class = false,
        statusNote = note,
    )

    private fun enc(v: String): String = URLEncoder.encode(v, "UTF-8")
}
