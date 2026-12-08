package com.mastercloud.car.core.api

import android.content.Context
import android.net.Uri
import android.util.Base64
import com.mastercloud.car.BuildConfig
import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.recovery.CrashRecoveryManager
import com.mastercloud.car.core.security.SecureVault
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okio.BufferedSink
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import java.io.InputStream
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.TimeUnit

data class AuthUserSession(
    val userId: String,
    val email: String,
    val displayName: String,
    val accessToken: String,
)

data class CloudQuota(
    val totalQuotaBytes: Long,
    val usedStorageBytes: Long,
    val tier: String,
    val source: String,
)

data class CloudFolder(
    val id: String,
    val name: String,
    val parentFolderId: String?,
    val color: String?,
    val updatedAt: String?,
)

data class CloudFile(
    val id: String,
    val name: String,
    val parentFolderId: String?,
    val storagePath: String,
    val mimeType: String,
    val sizeBytes: Long,
    val extension: String,
    val isStarred: Boolean,
    val createdAt: String?,
    val updatedAt: String?,
)

sealed class ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>()
    data class Err(val message: String, val code: Int = -1) : ApiResult<Nothing>()
}

class SupabaseClient(
    private val context: Context,
    private val settingsStore: AppSettingsStore,
    private val vault: SecureVault,
    private val logger: CrashRecoveryManager,
) {
    val http: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(45, TimeUnit.SECONDS)
        .writeTimeout(60, TimeUnit.SECONDS)
        .build()

    private val _session = MutableStateFlow(loadStoredSession())
    val session: StateFlow<AuthUserSession?> = _session.asStateFlow()

    private val jsonType = "application/json; charset=utf-8".toMediaType()

    private fun baseUrl(): String {
        val url = settingsStore.current.supabaseUrl.trim().trimEnd('/')
        return if (url.startsWith("https://")) url else ""
    }

    private fun anonKey(): String = settingsStore.current.supabaseAnonKey.trim()

    fun isConfigured(): Boolean = baseUrl().isNotBlank() && anonKey().isNotBlank()

    fun bucketName(): String = BuildConfig.SUPABASE_STORAGE_BUCKET.ifBlank { "master-cloud-files" }

    private fun loadStoredSession(): AuthUserSession? {
        val tok = vault.getString(SecureVault.KEY_ACCESS_TOKEN) ?: return null
        val uid = vault.getString(SecureVault.KEY_USER_ID) ?: return null
        val email = vault.getString(SecureVault.KEY_USER_EMAIL) ?: ""
        val name = vault.getString(SecureVault.KEY_USER_NAME) ?: email.substringBefore('@').ifBlank { "Driver" }
        return AuthUserSession(uid, email, name, tok)
    }

    suspend fun checkHealth(): Boolean = withContext(Dispatchers.IO) {
        if (!isConfigured()) return@withContext false
        try {
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/health")
                .header("apikey", anonKey())
                .get()
                .build()
            http.newCall(req).execute().use { it.isSuccessful }
        } catch (_: Throwable) {
            false
        }
    }

    /** Warms TLS + HTTP/2 connection pool without heavy payload transfer. */
    suspend fun preconnect(): Long = withContext(Dispatchers.IO) {
        if (!isConfigured() || settingsStore.current.offlineMode) return@withContext -1L
        val t0 = System.nanoTime()
        try {
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/health")
                .header("apikey", anonKey())
                .get()
                .build()
            http.newCall(req).execute().use {
                (System.nanoTime() - t0) / 1_000_000L
            }
        } catch (_: Throwable) {
            -1L
        }
    }

    fun buildGoogleOAuthAuthorizeUrl(redirectTo: String = OAUTH_REDIRECT_URI): String? {
        if (!isConfigured()) return null
        val bytes = ByteArray(48)
        SecureRandom().nextBytes(bytes)
        val verifier = Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        vault.putString(SecureVault.KEY_OAUTH_VERIFIER, verifier)
        val digest = MessageDigest.getInstance("SHA-256").digest(verifier.toByteArray(Charsets.US_ASCII))
        val challenge = Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        return "${baseUrl()}/auth/v1/authorize" +
            "?provider=google" +
            "&redirect_to=${enc(redirectTo)}" +
            "&code_challenge=${enc(challenge)}" +
            "&code_challenge_method=s256" +
            "&prompt=select_account"
    }

    suspend fun completeOAuthCallback(uri: Uri): ApiResult<AuthUserSession> = withContext(Dispatchers.IO) {
        if (!isConfigured()) return@withContext ApiResult.Err("Supabase endpoint not configured.")
        val errDesc = uri.getQueryParameter("error_description") ?: uri.getQueryParameter("error")
        if (!errDesc.isNullOrBlank()) {
            return@withContext ApiResult.Err("Google Sign-In error: $errDesc")
        }

        // 1. PKCE authorization code flow (?code=...)
        val code = uri.getQueryParameter("code")
        if (!code.isNullOrBlank()) {
            val verifier = vault.getString(SecureVault.KEY_OAUTH_VERIFIER).orEmpty()
            vault.putString(SecureVault.KEY_OAUTH_VERIFIER, null)
            return@withContext try {
                val payload = JSONObject()
                    .put("auth_code", code)
                    .put("code_verifier", verifier)
                val req = Request.Builder()
                    .url("${baseUrl()}/auth/v1/token?grant_type=pkce")
                    .header("apikey", anonKey())
                    .header("Content-Type", "application/json")
                    .post(payload.toString().toRequestBody(jsonType))
                    .build()
                http.newCall(req).execute().use { resp ->
                    val raw = resp.body?.string().orEmpty()
                    if (!resp.isSuccessful) {
                        val msg = runCatching { JSONObject(raw).optString("error_description") }.getOrNull()
                            ?.ifBlank { "OAuth exchange failed (HTTP ${resp.code})" } ?: "HTTP ${resp.code}"
                        return@withContext ApiResult.Err(msg, resp.code)
                    }
                    val sess = parseAuthResponse(JSONObject(raw))
                        ?: return@withContext ApiResult.Err("Invalid OAuth session payload")
                    _session.value = sess
                    ensureProfileAndQuotaRow(sess)
                    logger.log("INFO", "Auth", "Signed in via Google OAuth (${sess.email})")
                    ApiResult.Ok(sess)
                }
            } catch (t: Throwable) {
                ApiResult.Err(t.message ?: "OAuth PKCE failure")
            }
        }

        // 2. Fragment fallback (#access_token=...&refresh_token=...)
        val frag = uri.fragment.orEmpty()
        if (frag.contains("access_token=")) {
            val params = frag.split("&").mapNotNull { part ->
                val idx = part.indexOf('=')
                if (idx > 0) part.substring(0, idx) to Uri.decode(part.substring(idx + 1)) else null
            }.toMap()
            val accessTok = params["access_token"].orEmpty()
            val refreshTok = params["refresh_token"].orEmpty()
            if (accessTok.isNotBlank()) {
                return@withContext fetchUserAndEstablishSession(accessTok, refreshTok)
            }
        }

        ApiResult.Err("Missing authorization token in Google callback.")
    }

    private fun fetchUserAndEstablishSession(accessToken: String, refreshToken: String): ApiResult<AuthUserSession> {
        return try {
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/user")
                .header("apikey", anonKey())
                .header("Authorization", "Bearer $accessToken")
                .get()
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) return ApiResult.Err("OAuth user lookup failed (HTTP ${resp.code})", resp.code)
                val userJson = JSONObject(raw)
                val wrapper = JSONObject()
                    .put("access_token", accessToken)
                    .put("refresh_token", refreshToken)
                    .put("user", userJson)
                val sess = parseAuthResponse(wrapper) ?: return ApiResult.Err("Incomplete user payload")
                _session.value = sess
                ensureProfileAndQuotaRow(sess)
                logger.log("INFO", "Auth", "Signed in via Google OAuth (${sess.email})")
                ApiResult.Ok(sess)
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "OAuth user fetch error")
        }
    }

    suspend fun signIn(email: String, password: String): ApiResult<AuthUserSession> = withContext(Dispatchers.IO) {
        if (!isConfigured()) return@withContext ApiResult.Err("Supabase HTTPS endpoint not configured.")
        if (settingsStore.current.offlineMode) return@withContext ApiResult.Err("Offline mode is enabled.")
        try {
            val body = JSONObject().put("email", email.trim()).put("password", password)
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/token?grant_type=password")
                .header("apikey", anonKey())
                .header("Content-Type", "application/json")
                .post(body.toString().toRequestBody(jsonType))
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    val errObj = runCatching { JSONObject(raw) }.getOrNull()
                    val msg = errObj?.optString("error_description")
                        ?.ifBlank { errObj.optString("msg") }
                        ?.ifBlank { errObj.optString("message") }
                        ?: "Sign in failed (HTTP ${resp.code})"
                    return@withContext ApiResult.Err(msg, resp.code)
                }
                val parsed = parseAuthResponse(JSONObject(raw))
                    ?: return@withContext ApiResult.Err("Invalid authentication payload")
                _session.value = parsed
                ensureProfileAndQuotaRow(parsed)
                logger.log("INFO", "Auth", "Signed in to Master Cloud (${parsed.email})")
                ApiResult.Ok(parsed)
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Network error during sign in")
        }
    }

    suspend fun signUp(email: String, password: String, displayName: String): ApiResult<String> = withContext(Dispatchers.IO) {
        if (!isConfigured()) return@withContext ApiResult.Err("Supabase HTTPS endpoint not configured.")
        try {
            val body = JSONObject()
                .put("email", email.trim())
                .put("password", password)
                .put("data", JSONObject().put("display_name", displayName.trim()).put("full_name", displayName.trim()))
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/signup")
                .header("apikey", anonKey())
                .header("Content-Type", "application/json")
                .post(body.toString().toRequestBody(jsonType))
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (!resp.isSuccessful) {
                    val errObj = runCatching { JSONObject(raw) }.getOrNull()
                    val msg = errObj?.optString("msg")?.ifBlank { errObj.optString("message") }
                        ?: "Sign up failed (HTTP ${resp.code})"
                    return@withContext ApiResult.Err(msg, resp.code)
                }
                val json = JSONObject(raw)
                val parsed = parseAuthResponse(json)
                if (parsed != null) {
                    _session.value = parsed
                    ensureProfileAndQuotaRow(parsed)
                    return@withContext ApiResult.Ok("Account created and signed in.")
                }
                ApiResult.Ok("Verification email sent. Check your inbox before signing in.")
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Network error during sign up")
        }
    }

    suspend fun refreshSessionIfNeeded(): AuthUserSession? = withContext(Dispatchers.IO) {
        val refreshTok = vault.getString(SecureVault.KEY_REFRESH_TOKEN) ?: return@withContext _session.value
        if (!isConfigured() || settingsStore.current.offlineMode) return@withContext _session.value
        try {
            val body = JSONObject().put("refresh_token", refreshTok)
            val req = Request.Builder()
                .url("${baseUrl()}/auth/v1/token?grant_type=refresh_token")
                .header("apikey", anonKey())
                .header("Content-Type", "application/json")
                .post(body.toString().toRequestBody(jsonType))
                .build()
            http.newCall(req).execute().use { resp ->
                if (!resp.isSuccessful) return@withContext _session.value
                val parsed = parseAuthResponse(JSONObject(resp.body?.string().orEmpty()))
                if (parsed != null) _session.value = parsed
                parsed
            }
        } catch (_: Throwable) {
            _session.value
        }
    }

    suspend fun signOut() = withContext(Dispatchers.IO) {
        val tok = _session.value?.accessToken
        if (tok != null && isConfigured()) {
            runCatching {
                val req = Request.Builder()
                    .url("${baseUrl()}/auth/v1/logout")
                    .header("apikey", anonKey())
                    .header("Authorization", "Bearer $tok")
                    .post("{}".toRequestBody(jsonType))
                    .build()
                http.newCall(req).execute().close()
            }
        }
        vault.clearAuthSession()
        _session.value = null
        logger.log("INFO", "Auth", "Signed out")
    }

    suspend fun fetchStorageQuota(): ApiResult<CloudQuota> = withContext(Dispatchers.IO) {
        val sess = _session.value ?: return@withContext ApiResult.Err("Not signed in")
        if (!isConfigured()) return@withContext ApiResult.Err("Supabase not configured")
        val url = "${baseUrl()}/rest/v1/storage_quotas?user_id=eq.${enc(sess.userId)}&select=total_quota_bytes,used_storage_bytes,tier"
        executeAuthedJson(Request.Builder().url(url).get()) { raw ->
            val arr = JSONArray(raw)
            if (arr.length() == 0) {
                CloudQuota(0L, 0L, "unprovisioned", "Supabase (no quota row)")
            } else {
                val row = arr.getJSONObject(0)
                CloudQuota(
                    totalQuotaBytes = row.optLong("total_quota_bytes", 0L),
                    usedStorageBytes = row.optLong("used_storage_bytes", 0L),
                    tier = row.optString("tier", "free"),
                    source = "Supabase Backend Entitlement"
                )
            }
        }
    }

    suspend fun listFolders(parentFolderId: String? = null, includeDeleted: Boolean = false): ApiResult<List<CloudFolder>> =
        withContext(Dispatchers.IO) {
            val sess = _session.value ?: return@withContext ApiResult.Err("Sign in required")
            val filter = buildString {
                append("owner_id=eq.${enc(sess.userId)}")
                if (includeDeleted) {
                    append("&deleted_at=not.is.null")
                } else {
                    append("&deleted_at=is.null")
                    if (parentFolderId == null) append("&parent_folder_id=is.null")
                    else append("&parent_folder_id=eq.${enc(parentFolderId)}")
                }
                append("&select=id,name,parent_folder_id,color,updated_at&order=name.asc")
            }
            executeAuthedJson(Request.Builder().url("${baseUrl()}/rest/v1/folders?$filter").get()) { raw ->
                val arr = JSONArray(raw)
                val out = ArrayList<CloudFolder>(arr.length())
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    out.add(
                        CloudFolder(
                            id = o.getString("id"),
                            name = o.getString("name"),
                            parentFolderId = o.optString("parent_folder_id").takeIf { it.isNotBlank() && it != "null" },
                            color = o.optString("color").takeIf { it.isNotBlank() && it != "null" },
                            updatedAt = o.optString("updated_at").takeIf { it.isNotBlank() && it != "null" },
                        )
                    )
                }
                out
            }
        }

    suspend fun listFiles(parentFolderId: String? = null, includeDeleted: Boolean = false, queryText: String? = null): ApiResult<List<CloudFile>> =
        withContext(Dispatchers.IO) {
            val sess = _session.value ?: return@withContext ApiResult.Err("Sign in required")
            val filter = buildString {
                append("owner_id=eq.${enc(sess.userId)}")
                if (includeDeleted) {
                    append("&deleted_at=not.is.null")
                } else {
                    append("&deleted_at=is.null")
                    if (!queryText.isNullOrBlank()) {
                        append("&name=ilike.${enc("*${queryText.trim()}*")}")
                    } else if (parentFolderId == null) {
                        append("&parent_folder_id=is.null")
                    } else {
                        append("&parent_folder_id=eq.${enc(parentFolderId)}")
                    }
                }
                append("&select=id,name,parent_folder_id,storage_path,mime_type,size_bytes,extension,is_starred,created_at,updated_at&order=created_at.desc&limit=200")
            }
            executeAuthedJson(Request.Builder().url("${baseUrl()}/rest/v1/files?$filter").get()) { raw ->
                parseCloudFileList(JSONArray(raw))
            }
        }

    suspend fun listMediaFiles(categoryPrefix: String? = null): ApiResult<List<CloudFile>> = withContext(Dispatchers.IO) {
        val sess = _session.value ?: return@withContext ApiResult.Err("Sign in required")
        val filter = buildString {
            append("owner_id=eq.${enc(sess.userId)}&deleted_at=is.null")
            if (!categoryPrefix.isNullOrBlank()) {
                append("&mime_type=ilike.${enc("$categoryPrefix*")}")
            }
            append("&select=id,name,parent_folder_id,storage_path,mime_type,size_bytes,extension,is_starred,created_at,updated_at&order=created_at.desc&limit=200")
        }
        executeAuthedJson(Request.Builder().url("${baseUrl()}/rest/v1/files?$filter").get()) { raw ->
            parseCloudFileList(JSONArray(raw))
        }
    }

    suspend fun createFolder(name: String, parentFolderId: String?): ApiResult<CloudFolder> = withContext(Dispatchers.IO) {
        val sess = _session.value ?: return@withContext ApiResult.Err("Sign in required")
        val payload = JSONObject()
            .put("owner_id", sess.userId)
            .put("parent_folder_id", parentFolderId ?: JSONObject.NULL)
            .put("name", name.trim())
            .put("color", "#00E5FF")
        val req = Request.Builder()
            .url("${baseUrl()}/rest/v1/folders")
            .header("Prefer", "return=representation")
            .post(payload.toString().toRequestBody(jsonType))
        executeAuthedJson(req) { raw ->
            val arr = JSONArray(raw)
            val o = arr.getJSONObject(0)
            CloudFolder(
                id = o.getString("id"),
                name = o.getString("name"),
                parentFolderId = o.optString("parent_folder_id").takeIf { it.isNotBlank() && it != "null" },
                color = o.optString("color"),
                updatedAt = o.optString("updated_at"),
            )
        }
    }

    suspend fun renameFile(fileId: String, newName: String): ApiResult<Boolean> = withContext(Dispatchers.IO) {
        val ext = newName.substringAfterLast('.', "")
        val payload = JSONObject().put("name", newName.trim()).put("extension", ext)
        val req = Request.Builder()
            .url("${baseUrl()}/rest/v1/files?id=eq.${enc(fileId)}")
            .patch(payload.toString().toRequestBody(jsonType))
        executeAuthedJson(req) { true }
    }

    suspend fun softDeleteFile(fileId: String): ApiResult<Boolean> = withContext(Dispatchers.IO) {
        val nowIso = java.time.Instant.now().toString()
        val payload = JSONObject().put("deleted_at", nowIso)
        val req = Request.Builder()
            .url("${baseUrl()}/rest/v1/files?id=eq.${enc(fileId)}")
            .patch(payload.toString().toRequestBody(jsonType))
        executeAuthedJson(req) { true }
    }

    suspend fun permanentDeleteFile(file: CloudFile): ApiResult<Boolean> = withContext(Dispatchers.IO) {
        val sess = _session.value ?: return@withContext ApiResult.Err("Sign in required")
        // Delete object from Supabase Storage if it belongs to this bucket path
        if (!file.storagePath.startsWith("http") && !file.storagePath.startsWith("tgcloud:") && !file.storagePath.startsWith("zdrive:")) {
            runCatching {
                val storageReq = Request.Builder()
                    .url("${baseUrl()}/storage/v1/object/${bucketName()}/${file.storagePath}")
                    .header("apikey", anonKey())
                    .header("Authorization", "Bearer ${sess.accessToken}")
                    .delete()
                    .build()
                http.newCall(storageReq).execute().close()
            }
        }
        val req = Request.Builder()
            .url("${baseUrl()}/rest/v1/files?id=eq.${enc(file.id)}")
            .delete()
        executeAuthedJson(req) { true }
    }

    suspend fun permanentDeleteFolder(folderId: String): ApiResult<Boolean> = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${baseUrl()}/rest/v1/folders?id=eq.${enc(folderId)}")
            .delete()
        executeAuthedJson(req) { true }
    }

    /**
     * Streams a file directly from ContentResolver / InputStream to Supabase Storage without loading
     * the whole file into 2GB RAM, then registers metadata in `files`.
     */
    suspend fun uploadStreamToDrive(
        fileName: String,
        mimeType: String,
        sizeBytes: Long,
        parentFolderId: String?,
        openStream: () -> InputStream?,
        onProgress: (bytesSent: Long) -> Unit,
    ): ApiResult<CloudFile> = withContext(Dispatchers.IO) {
        val sess = refreshSessionIfNeeded() ?: _session.value ?: return@withContext ApiResult.Err("Sign in required")
        val safeName = fileName.replace(Regex("[^a-zA-Z0-9._-]"), "_")
        val storagePath = "${sess.userId}/${System.currentTimeMillis()}_$safeName"

        val streamingBody = object : RequestBody() {
            override fun contentType() = mimeType.ifBlank { "application/octet-stream" }.toMediaType()
            override fun contentLength(): Long = if (sizeBytes > 0) sizeBytes else -1L
            override fun writeTo(sink: BufferedSink) {
                val input = openStream() ?: throw IllegalStateException("Cannot open source stream")
                input.use { stream ->
                    val buffer = ByteArray(32 * 1024)
                    var sent = 0L
                    while (true) {
                        val read = stream.read(buffer)
                        if (read <= 0) break
                        sink.write(buffer, 0, read)
                        sent += read
                        onProgress(sent)
                    }
                }
            }
        }

        val uploadReq = Request.Builder()
            .url("${baseUrl()}/storage/v1/object/${bucketName()}/$storagePath")
            .header("apikey", anonKey())
            .header("Authorization", "Bearer ${sess.accessToken}")
            .header("x-upsert", "true")
            .post(streamingBody)
            .build()

        http.newCall(uploadReq).execute().use { resp ->
            if (!resp.isSuccessful) {
                val msg = resp.body?.string().orEmpty()
                return@withContext ApiResult.Err("Storage upload HTTP ${resp.code}: $msg", resp.code)
            }
        }

        val ext = fileName.substringAfterLast('.', "").lowercase()
        val rowPayload = JSONObject()
            .put("owner_id", sess.userId)
            .put("parent_folder_id", parentFolderId ?: JSONObject.NULL)
            .put("name", fileName)
            .put("storage_path", storagePath)
            .put("mime_type", mimeType.ifBlank { "application/octet-stream" })
            .put("size_bytes", sizeBytes)
            .put("extension", ext)

        val insertReq = Request.Builder()
            .url("${baseUrl()}/rest/v1/files")
            .header("Prefer", "return=representation")
            .post(rowPayload.toString().toRequestBody(jsonType))

        executeAuthedJson(insertReq) { raw ->
            parseCloudFileList(JSONArray(raw)).first()
        }
    }

    /**
     * Resolves a direct streaming URL + headers for ExoPlayer or Range-resumable download.
     */
    suspend fun resolvePlayableStreamUrl(file: CloudFile): Pair<String, Map<String, String>>? = withContext(Dispatchers.IO) {
        val sp = file.storagePath.trim()
        if (sp.startsWith("https://") || sp.startsWith("http://")) {
            return@withContext sp to emptyMap()
        }
        val sess = refreshSessionIfNeeded() ?: _session.value ?: return@withContext null
        if (sp.startsWith("tgcloud:") || sp.startsWith("zdrive:")) {
            // Requires Car Gateway bridge if present
            val gw = settingsStore.current.gatewayUrl.trim().trimEnd('/')
            if (gw.isNotBlank()) {
                val gwTok = vault.getString(SecureVault.KEY_GATEWAY_TOKEN).orEmpty()
                val hdrs = mutableMapOf("Authorization" to "Bearer ${gwTok.ifBlank { sess.accessToken }}")
                return@withContext "$gw/api/car/drive/stream?storage_path=${enc(sp)}&name=${enc(file.name)}" to hdrs
            }
            return@withContext null
        }

        // Try signed URL first so Media3 ExoPlayer plays effortlessly with Range requests
        try {
            val signReq = Request.Builder()
                .url("${baseUrl()}/storage/v1/object/sign/${bucketName()}/$sp")
                .header("apikey", anonKey())
                .header("Authorization", "Bearer ${sess.accessToken}")
                .header("Content-Type", "application/json")
                .post(JSONObject().put("expiresIn", 3600).toString().toRequestBody(jsonType))
                .build()
            http.newCall(signReq).execute().use { resp ->
                if (resp.isSuccessful) {
                    val obj = JSONObject(resp.body?.string().orEmpty())
                    val signed = obj.optString("signedURL")
                    if (signed.isNotBlank()) {
                        val full = if (signed.startsWith("http")) signed else "${baseUrl()}/storage/v1$signed"
                        return@withContext full to emptyMap()
                    }
                }
            }
        } catch (_: Throwable) {
        }

        val authUrl = "${baseUrl()}/storage/v1/object/authenticated/${bucketName()}/$sp"
        val headers = mapOf(
            "apikey" to anonKey(),
            "Authorization" to "Bearer ${sess.accessToken}"
        )
        authUrl to headers
    }

    private fun ensureProfileAndQuotaRow(sess: AuthUserSession) {
        runCatching {
            val profileBody = JSONObject()
                .put("id", sess.userId)
                .put("email", sess.email)
                .put("display_name", sess.displayName)
                .put("updated_at", java.time.Instant.now().toString())
            val req = Request.Builder()
                .url("${baseUrl()}/rest/v1/profiles?on_conflict=id")
                .header("apikey", anonKey())
                .header("Authorization", "Bearer ${sess.accessToken}")
                .header("Prefer", "resolution=merge-duplicates")
                .post(profileBody.toString().toRequestBody(jsonType))
                .build()
            http.newCall(req).execute().close()
        }
    }

    private fun parseAuthResponse(json: JSONObject): AuthUserSession? {
        val accessToken = json.optString("access_token")
        val refreshToken = json.optString("refresh_token")
        val userObj = json.optJSONObject("user") ?: return null
        val uid = userObj.optString("id")
        if (accessToken.isBlank() || uid.isBlank()) return null
        val email = userObj.optString("email", "")
        val meta = userObj.optJSONObject("user_metadata")
        val name = meta?.optString("display_name")?.ifBlank {
            meta.optString("full_name").ifBlank { email.substringBefore('@') }
        } ?: email.substringBefore('@').ifBlank { "Master Cloud Driver" }

        vault.putString(SecureVault.KEY_ACCESS_TOKEN, accessToken)
        if (refreshToken.isNotBlank()) vault.putString(SecureVault.KEY_REFRESH_TOKEN, refreshToken)
        vault.putString(SecureVault.KEY_USER_ID, uid)
        vault.putString(SecureVault.KEY_USER_EMAIL, email)
        vault.putString(SecureVault.KEY_USER_NAME, name)
        return AuthUserSession(uid, email, name, accessToken)
    }

    private inline fun <T> executeAuthedJson(builder: Request.Builder, parse: (String) -> T): ApiResult<T> {
        val sess = _session.value ?: return ApiResult.Err("Sign in required")
        if (!isConfigured()) return ApiResult.Err("Supabase not configured")
        if (settingsStore.current.offlineMode) return ApiResult.Err("Offline mode enabled")
        return try {
            val req = builder
                .header("apikey", anonKey())
                .header("Authorization", "Bearer ${sess.accessToken}")
                .build()
            http.newCall(req).execute().use { resp ->
                val raw = resp.body?.string().orEmpty()
                if (resp.code == 401) {
                    // Attempt single token refresh
                    val refreshTok = vault.getString(SecureVault.KEY_REFRESH_TOKEN)
                    if (!refreshTok.isNullOrBlank()) {
                        val refReq = Request.Builder()
                            .url("${baseUrl()}/auth/v1/token?grant_type=refresh_token")
                            .header("apikey", anonKey())
                            .header("Content-Type", "application/json")
                            .post(JSONObject().put("refresh_token", refreshTok).toString().toRequestBody(jsonType))
                            .build()
                        http.newCall(refReq).execute().use { r2 ->
                            if (r2.isSuccessful) {
                                val nextSess = parseAuthResponse(JSONObject(r2.body?.string().orEmpty()))
                                if (nextSess != null) {
                                    _session.value = nextSess
                                    val retried = builder
                                        .header("apikey", anonKey())
                                        .header("Authorization", "Bearer ${nextSess.accessToken}")
                                        .build()
                                    http.newCall(retried).execute().use { r3 ->
                                        val body3 = r3.body?.string().orEmpty()
                                        return if (r3.isSuccessful) ApiResult.Ok(parse(body3))
                                        else ApiResult.Err("HTTP ${r3.code}: $body3", r3.code)
                                    }
                                }
                            }
                        }
                    }
                }
                if (!resp.isSuccessful) {
                    return ApiResult.Err("HTTP ${resp.code}: ${raw.take(240)}", resp.code)
                }
                ApiResult.Ok(parse(raw))
            }
        } catch (t: Throwable) {
            ApiResult.Err(t.message ?: "Network error")
        }
    }

    private fun parseCloudFileList(arr: JSONArray): List<CloudFile> {
        val out = ArrayList<CloudFile>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            out.add(
                CloudFile(
                    id = o.getString("id"),
                    name = o.getString("name"),
                    parentFolderId = o.optString("parent_folder_id").takeIf { it.isNotBlank() && it != "null" },
                    storagePath = o.optString("storage_path", ""),
                    mimeType = o.optString("mime_type", "application/octet-stream"),
                    sizeBytes = o.optLong("size_bytes", 0L),
                    extension = o.optString("extension", ""),
                    isStarred = o.optBoolean("is_starred", false),
                    createdAt = o.optString("created_at").takeIf { it.isNotBlank() && it != "null" },
                    updatedAt = o.optString("updated_at").takeIf { it.isNotBlank() && it != "null" },
                )
            )
        }
        return out
    }

    private fun enc(v: String): String = URLEncoder.encode(v, "UTF-8")

    companion object {
        const val OAUTH_REDIRECT_URI = "com.mastercloud.car://auth/callback"
    }
}
