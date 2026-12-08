package com.mastercloud.car.ui.settings

import android.content.Intent
import android.media.MediaCodecList
import android.net.Uri
import android.os.Bundle
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.widget.Toast
import androidx.activity.result.contract.ActivityResultContracts
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.mastercloud.car.MainActivity
import com.mastercloud.car.MasterCloudCarApp
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.core.security.SecureVault
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.FragmentSettingsBinding
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class SettingsFragment : Fragment() {

    private var _binding: FragmentSettingsBinding? = null
    private val binding get() = _binding!!

    private val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(requireContext())

    private val exportLauncher = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        if (uri == null) return@registerForActivityResult
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val json = app.settingsStore.exportPublicBackupJson()
            requireContext().contentResolver.openOutputStream(uri)?.use { out ->
                out.write(json.toByteArray(Charsets.UTF_8))
            }
            withContext(Dispatchers.Main) {
                Toast.makeText(requireContext(), "Settings backup exported.", Toast.LENGTH_SHORT).show()
            }
        }
    }

    private val importLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@registerForActivityResult
        viewLifecycleOwner.lifecycleScope.launch(Dispatchers.IO) {
            val txt = requireContext().contentResolver.openInputStream(uri)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
            val ok = app.settingsStore.importPublicBackupJson(txt)
            withContext(Dispatchers.Main) {
                Toast.makeText(requireContext(), if (ok) "Settings restored." else "Invalid backup JSON.", Toast.LENGTH_SHORT).show()
                populateFields()
            }
        }
    }

    override fun onCreateView(inflater: LayoutInflater, container: ViewGroup?, savedInstanceState: Bundle?): View {
        _binding = FragmentSettingsBinding.inflate(inflater, container, false)
        return binding.root
    }

    override fun onViewCreated(view: View, savedInstanceState: Bundle?) {
        super.onViewCreated(view, savedInstanceState)

        populateFields()
        loadAuditAndLogs()

        binding.btnSignIn.setOnClickListener {
            val email = binding.edtAuthEmail.text.toString().trim()
            val pwd = binding.edtAuthPassword.text.toString()
            if (email.isBlank() || pwd.isBlank()) {
                Toast.makeText(requireContext(), "Enter email and password.", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            viewLifecycleOwner.lifecycleScope.launch {
                when (val res = app.supabaseClient.signIn(email, pwd)) {
                    is ApiResult.Ok -> Toast.makeText(requireContext(), "Signed in as ${res.value.email}", Toast.LENGTH_SHORT).show()
                    is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_LONG).show()
                }
            }
        }

        binding.btnSignUp.setOnClickListener {
            val email = binding.edtAuthEmail.text.toString().trim()
            val pwd = binding.edtAuthPassword.text.toString()
            if (email.isBlank() || pwd.length < 6) {
                Toast.makeText(requireContext(), "Enter valid email and 6+ char password.", Toast.LENGTH_SHORT).show()
                return@setOnClickListener
            }
            viewLifecycleOwner.lifecycleScope.launch {
                when (val res = app.supabaseClient.signUp(email, pwd, email.substringBefore('@'))) {
                    is ApiResult.Ok -> Toast.makeText(requireContext(), res.value, Toast.LENGTH_LONG).show()
                    is ApiResult.Err -> Toast.makeText(requireContext(), res.message, Toast.LENGTH_LONG).show()
                }
            }
        }

        binding.btnSignOut.setOnClickListener {
            viewLifecycleOwner.lifecycleScope.launch {
                app.supabaseClient.signOut()
                app.turboEngine.clearCloudSnapshots()
                Toast.makeText(requireContext(), "Signed out.", Toast.LENGTH_SHORT).show()
            }
        }

        binding.btnSettingsGoogleSignIn.setOnClickListener {
            (activity as? MainActivity)?.openAccountLoginDialog(isStartupPrompt = false)
        }

        binding.btnPresetEmulator.setOnClickListener {
            binding.edtGatewayUrl.setText("http://10.0.2.2:9070")
        }

        binding.btnSaveEndpoints.setOnClickListener {
            val gwUrl = binding.edtGatewayUrl.text.toString().trim().trimEnd('/')
            val gwTok = binding.edtGatewayToken.text.toString().trim()
            val aiUrl = binding.edtAi15bUrl.text.toString().trim().trimEnd('/')
            val aiTok = binding.edtAi15bToken.text.toString().trim()

            app.settingsStore.update {
                it.copy(gatewayUrl = gwUrl, ai15bEndpointUrl = aiUrl)
            }
            app.secureVault.putString(SecureVault.KEY_GATEWAY_TOKEN, gwTok)
            app.secureVault.putString(SecureVault.KEY_AI_15B_TOKEN, aiTok)

            viewLifecycleOwner.lifecycleScope.launch {
                val (gwOk, rtt) = app.gatewayClient.checkGatewayHealth()
                val sbOk = app.supabaseClient.checkHealth()
                app.networkMonitor.updateProbes(sbOk, gwOk, rtt)
                Toast.makeText(
                    requireContext(),
                    "Saved · Supabase=${if (sbOk) "OK" else "Offline"}, Gateway=${if (gwOk) "OK (${rtt}ms)" else "Offline"}",
                    Toast.LENGTH_LONG
                ).show()
            }
        }

        binding.btnBackupSettings.setOnClickListener {
            exportLauncher.launch("master-cloud-car-settings.json")
        }
        binding.btnRestoreSettings.setOnClickListener {
            importLauncher.launch(arrayOf("application/json", "*/*"))
        }

        binding.btnClearLogs.setOnClickListener {
            app.crashRecovery.clearLogs()
            binding.txtDiagnosticLogs.text = "Logs cleared."
        }

        viewLifecycleOwner.lifecycleScope.launch {
            app.supabaseClient.session.collect { sess ->
                if (_binding != null) {
                    binding.txtSettingsAuthStatus.text = if (sess != null) {
                        "Signed in: ${sess.displayName} (${sess.email})"
                    } else {
                        "Not signed in · Supabase URL: ${app.settingsStore.current.supabaseUrl.ifBlank { "Unconfigured" }}"
                    }
                }
            }
        }
    }

    private fun populateFields() {
        val s = app.settingsStore.current
        binding.edtGatewayUrl.setText(s.gatewayUrl)
        binding.edtAi15bUrl.setText(s.ai15bEndpointUrl)
        binding.edtGatewayToken.setText(app.secureVault.getString(SecureVault.KEY_GATEWAY_TOKEN).orEmpty())
        binding.edtAi15bToken.setText(app.secureVault.getString(SecureVault.KEY_AI_15B_TOKEN).orEmpty())
    }

    private fun loadAuditAndLogs() {
        viewLifecycleOwner.lifecycleScope.launch {
            val auditText = withContext(Dispatchers.IO) {
                val sys = app.resourceMonitor.captureSnapshot()
                val codecs = runCatching {
                    val list = MediaCodecList(MediaCodecList.REGULAR_CODECS).codecInfos
                    val decoders = list.filter { !it.isEncoder && it.supportedTypes.any { t -> t.startsWith("video/") } }
                    val hwCount = decoders.count { !it.isSoftwareOnly }
                    val swCount = decoders.count { it.isSoftwareOnly }
                    "$hwCount HW video decoders, $swCount SW video decoders"
                }.getOrDefault("Unavailable")

                buildString {
                    appendLine("OS: Android ${sys.androidRelease} (API ${sys.sdkInt}) | Display: ${sys.screenWidthPx}x${sys.screenHeightPx}")
                    appendLine("CPU: ${sys.cpuCores} cores (${sys.cpuArchitecture}) | SoC: ${sys.socOrHardware}")
                    appendLine("Physical RAM: ${Formatters.formatBytes(sys.totalRamBytes)} | LowRamFlag: ${sys.isLowRamDeviceFlag}")
                    appendLine("Internal Flash: ${Formatters.formatBytes(sys.internalStorageFreeBytes)} free / ${Formatters.formatBytes(sys.internalStorageTotalBytes)}")
                    appendLine("Video Codecs: $codecs")
                    appendLine("Keystore AES-GCM: ${if (app.secureVault.keystoreAvailable) "Active" else "Fallback Mode"}")
                    append("Thermal Status: ${sys.thermalRestrictedReason ?: "${sys.thermalReadings.size} readable sensor(s)"}")
                }
            }
            if (_binding != null) binding.txtHardwareAudit.text = auditText

            app.database.diagnosticLogDao().observeLatest().collect { logs ->
                if (_binding == null) return@collect
                val fmt = SimpleDateFormat("HH:mm:ss", Locale.US)
                binding.txtDiagnosticLogs.text = if (logs.isEmpty()) {
                    app.crashRecovery.readCrashFileText().takeLast(2000)
                } else {
                    logs.take(30).joinToString("\n") { l ->
                        "${fmt.format(Date(l.timestamp))} [${l.level}/${l.tag}] ${l.message}"
                    }
                }
            }
        }
    }

    override fun onDestroyView() {
        _binding = null
        super.onDestroyView()
    }
}
