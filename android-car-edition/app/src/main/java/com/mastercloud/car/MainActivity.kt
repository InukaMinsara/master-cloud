package com.mastercloud.car

import android.app.PictureInPictureParams
import android.content.Intent
import android.content.res.Configuration
import android.hardware.usb.UsbManager
import android.os.Build
import android.os.Bundle
import android.util.Rational
import android.view.View
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import androidx.fragment.app.Fragment
import androidx.lifecycle.lifecycleScope
import com.mastercloud.car.core.util.Formatters
import com.mastercloud.car.databinding.ActivityMainBinding
import com.mastercloud.car.playback.MasterPlayService
import com.mastercloud.car.playback.PlaybackHub
import android.widget.Toast
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.ui.ai.MasterAiFragment
import com.mastercloud.car.ui.auth.CarAccountAuthDialog
import com.mastercloud.car.ui.dashboard.DashboardFragment
import com.mastercloud.car.ui.drive.MasterDriveFragment
import com.mastercloud.car.ui.gpu.MasterGpuFragment
import com.mastercloud.car.ui.play.MasterPlayFragment
import com.mastercloud.car.ui.player.MasterPlayerFragment
import com.mastercloud.car.ui.ram.MasterRamFragment
import com.mastercloud.car.ui.settings.SettingsFragment
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

class MainActivity : AppCompatActivity() {

    lateinit var binding: ActivityMainBinding
        private set

    val app: MasterCloudCarApp
        get() = MasterCloudCarApp.from(this)

    private var currentTab: String = TAB_DASHBOARD
    private var promptedLoginThisRun = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        binding = ActivityMainBinding.inflate(layoutInflater)
        setContentView(binding.root)

        // Respect Android 15 edge-to-edge system bars & automotive taskbar insets cleanly
        ViewCompat.setOnApplyWindowInsetsListener(binding.rootContainer) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        setupNavigation()
        setupMiniMediaBar()
        observeGlobalState()
        startLightweightStatusLoop()

        if (handleAuthDeepLink(intent)) return

        val requestedTab = intent?.getStringExtra(EXTRA_OPEN_TAB) ?: savedInstanceState?.getString(STATE_TAB)
        if (intent?.action == UsbManager.ACTION_USB_DEVICE_ATTACHED) {
            app.usbStorageManager.refresh("USB device attached")
            navigateTo(TAB_RAM)
        } else {
            navigateTo(requestedTab ?: TAB_DASHBOARD)
        }

        // Prompt direct Master Cloud account sign-in cleanly on first open when signed out
        if (savedInstanceState == null &&
            app.supabaseClient.session.value == null &&
            !app.settingsStore.current.offlineMode &&
            !promptedLoginThisRun &&
            requestedTab == null
        ) {
            promptedLoginThisRun = true
            binding.root.post { openAccountLoginDialog(isStartupPrompt = true) }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        if (handleAuthDeepLink(intent)) return
        if (intent.action == UsbManager.ACTION_USB_DEVICE_ATTACHED) {
            app.usbStorageManager.refresh("USB device attached")
            navigateTo(TAB_RAM)
        } else {
            intent.getStringExtra(EXTRA_OPEN_TAB)?.let { navigateTo(it) }
        }
    }

    private fun handleAuthDeepLink(inIntent: Intent?): Boolean {
        val data = inIntent?.data ?: return false
        if (data.scheme != "com.mastercloud.car" || data.host != "auth") return false
        lifecycleScope.launch {
            Toast.makeText(this@MainActivity, "Completing Google Sign-In...", Toast.LENGTH_SHORT).show()
            when (val res = app.supabaseClient.completeOAuthCallback(data)) {
                is ApiResult.Ok -> {
                    app.turboEngine.warmAllAsync()
                    Toast.makeText(this@MainActivity, "Signed in as ${res.value.displayName}", Toast.LENGTH_SHORT).show()
                    navigateTo(TAB_DRIVE)
                }
                is ApiResult.Err -> {
                    Toast.makeText(this@MainActivity, res.message, Toast.LENGTH_LONG).show()
                    openAccountLoginDialog(isStartupPrompt = false)
                }
            }
        }
        return true
    }

    fun openAccountLoginDialog(isStartupPrompt: Boolean = false, onAuthenticated: (() -> Unit)? = null) {
        CarAccountAuthDialog.show(this, isStartupPrompt = isStartupPrompt, onAuthenticated = onAuthenticated)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        outState.putString(STATE_TAB, currentTab)
        super.onSaveInstanceState(outState)
    }

    fun navigateTo(tab: String) {
        currentTab = tab
        val fragment: Fragment = when (tab) {
            TAB_RAM -> MasterRamFragment()
            TAB_DRIVE -> MasterDriveFragment()
            TAB_GPU -> MasterGpuFragment()
            TAB_AI -> MasterAiFragment()
            TAB_PLAYER -> MasterPlayerFragment()
            TAB_PLAY -> MasterPlayFragment()
            TAB_SETTINGS -> SettingsFragment()
            else -> DashboardFragment()
        }
        // Replace single active module fragment with zero animation delay for Core-9-like snap response
        supportFragmentManager.beginTransaction()
            .setReorderingAllowed(true)
            .replace(R.id.fragmentContainer, fragment, tab)
            .commitAllowingStateLoss()

        updateNavHighlight(tab)
    }

    fun openVideoPlayerWithMedia(uriOrUrl: String, title: String, sourceType: String, headers: Map<String, String> = emptyMap()) {
        val frag = MasterPlayerFragment.newInstance(uriOrUrl, title, sourceType, headers)
        currentTab = TAB_PLAYER
        supportFragmentManager.beginTransaction()
            .replace(R.id.fragmentContainer, frag, TAB_PLAYER)
            .commitAllowingStateLoss()
        updateNavHighlight(TAB_PLAYER)
    }

    fun enterVideoPictureInPicture(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
        if (!packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_PICTURE_IN_PICTURE)) return false
        return try {
            val params = PictureInPictureParams.Builder()
                .setAspectRatio(Rational(16, 9))
                .build()
            enterPictureInPictureMode(params)
        } catch (_: Throwable) {
            false
        }
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        val chromeVis = if (isInPictureInPictureMode) View.GONE else View.VISIBLE
        binding.navRail.visibility = chromeVis
        binding.railDivider.visibility = chromeVis
        binding.topStatusBar.visibility = chromeVis
        binding.miniMediaBar.visibility = chromeVis
    }

    fun setFullScreenPlayerMode(fullscreen: Boolean) {
        val vis = if (fullscreen) View.GONE else View.VISIBLE
        binding.navRail.visibility = vis
        binding.railDivider.visibility = vis
        binding.topStatusBar.visibility = vis
        binding.miniMediaBar.visibility = vis
    }

    private fun setupNavigation() {
        binding.navDashboard.setOnClickListener { navigateTo(TAB_DASHBOARD) }
        binding.navRam.setOnClickListener { navigateTo(TAB_RAM) }
        binding.navDrive.setOnClickListener { navigateTo(TAB_DRIVE) }
        binding.navGpu.setOnClickListener { navigateTo(TAB_GPU) }
        binding.navAi.setOnClickListener { navigateTo(TAB_AI) }
        binding.navPlayer.setOnClickListener { navigateTo(TAB_PLAYER) }
        binding.navPlay.setOnClickListener { navigateTo(TAB_PLAY) }
        binding.navSettings.setOnClickListener { navigateTo(TAB_SETTINGS) }

        binding.pillMode.setOnClickListener {
            val cur = app.settingsStore.current
            val nextLowRam = !cur.lowRamMode
            app.settingsStore.update { it.copy(lowRamMode = nextLowRam) }
            app.cacheManager.reconfigureForLowRam(nextLowRam)
        }
        binding.pillUser.setOnClickListener { openAccountLoginDialog(isStartupPrompt = false) }
        binding.pillUsb.setOnClickListener { navigateTo(TAB_RAM) }
        binding.pillNetwork.setOnClickListener { navigateTo(TAB_SETTINGS) }
    }

    private fun setupMiniMediaBar() {
        binding.miniTrackArea.setOnClickListener {
            val st = PlaybackHub.state.value
            if (st.activeVideoTitle != null && st.currentTrack == null) {
                navigateTo(TAB_PLAYER)
            } else {
                navigateTo(TAB_PLAY)
            }
        }
        binding.btnMiniPlayPause.setOnClickListener {
            if (PlaybackHub.state.value.currentTrack != null) {
                PlaybackHub.togglePlaybackIntent(this)
            } else {
                navigateTo(TAB_PLAY)
            }
        }
        binding.btnMiniNext.setOnClickListener { PlaybackHub.nextTrackIntent(this) }
        binding.btnMiniPrev.setOnClickListener { PlaybackHub.prevTrackIntent(this) }
    }

    private fun updateNavHighlight(activeTab: String) {
        val pairs = listOf(
            TAB_DASHBOARD to binding.navDashboard,
            TAB_RAM to binding.navRam,
            TAB_DRIVE to binding.navDrive,
            TAB_GPU to binding.navGpu,
            TAB_AI to binding.navAi,
            TAB_PLAYER to binding.navPlayer,
            TAB_PLAY to binding.navPlay,
            TAB_SETTINGS to binding.navSettings,
        )
        for ((key, view) in pairs) {
            view.isSelected = (key == activeTab)
        }
    }

    private fun observeGlobalState() {
        lifecycleScope.launch {
            app.settingsStore.settings.collect { s ->
                binding.pillMode.text = when {
                    s.offlineMode -> "OFFLINE"
                    s.lowRamMode -> "LOW-RAM"
                    else -> "NORMAL"
                }
                val color = if (s.offlineMode) R.color.status_err else if (s.lowRamMode) R.color.status_warn else R.color.status_ok
                binding.pillMode.setTextColor(ContextCompat.getColor(this@MainActivity, color))
            }
        }

        lifecycleScope.launch {
            app.supabaseClient.session.collect { sess ->
                binding.pillUser.text = sess?.displayName ?: "Sign In"
            }
        }

        lifecycleScope.launch {
            app.usbStorageManager.usbState.collect { usb ->
                binding.pillUsb.text = when {
                    usb.safelyDetached -> "USB: Ejected"
                    usb.hasUsbStorage -> {
                        val cap = maxOf(usb.authorizedTotalBytes, usb.activeUsbTotalBytes, usb.removableVolumes.firstOrNull()?.totalBytes ?: 0L)
                        if (cap > 0) "USB: ${Formatters.formatBytes(cap)}" else "USB: Connected"
                    }
                    else -> "USB: None"
                }
                val c = if (usb.hasUsbStorage) R.color.status_ok else R.color.text_secondary
                binding.pillUsb.setTextColor(ContextCompat.getColor(this@MainActivity, c))
            }
        }

        lifecycleScope.launch {
            app.networkMonitor.status.collect { net ->
                val offlineOverride = app.settingsStore.current.offlineMode
                binding.pillNetwork.text = when {
                    offlineOverride -> "NET: Offline Mode"
                    !net.isConnected -> "NET: Offline"
                    net.gatewayLatencyMs != null -> "${net.transport.label} · ${net.gatewayLatencyMs}ms"
                    else -> "NET: ${net.transport.label}"
                }
                val c = if (offlineOverride || !net.isConnected) R.color.status_err else R.color.status_ok
                binding.pillNetwork.setTextColor(ContextCompat.getColor(this@MainActivity, c))
            }
        }

        lifecycleScope.launch {
            PlaybackHub.state.collect { media ->
                val track = media.currentTrack
                if (track != null) {
                    binding.txtMiniTitle.text = "${track.title} · ${track.artist}"
                    binding.txtMiniSubtitle.text = "${track.sourceType} · ${Formatters.formatDurationMs(media.positionMs)} / ${Formatters.formatDurationMs(media.durationMs)}"
                    binding.btnMiniPlayPause.setImageResource(if (media.isPlaying) R.drawable.ic_pause else R.drawable.ic_play)
                } else if (media.activeVideoTitle != null) {
                    binding.txtMiniTitle.text = media.activeVideoTitle
                    binding.txtMiniSubtitle.text = if (media.activeVideoPlaying) "MASTER PLAYER · Playing" else "MASTER PLAYER · Paused"
                    binding.btnMiniPlayPause.setImageResource(if (media.activeVideoPlaying) R.drawable.ic_pause else R.drawable.ic_play)
                } else {
                    binding.txtMiniTitle.text = "No media active · Tap Music or Player"
                    binding.txtMiniSubtitle.text = "MASTER PLAY / MASTER PLAYER Ready"
                    binding.btnMiniPlayPause.setImageResource(R.drawable.ic_play)
                }
            }
        }
    }

    private fun startLightweightStatusLoop() {
        lifecycleScope.launch {
            while (isActive) {
                val snap = withContext(Dispatchers.IO) {
                    app.resourceMonitor.captureSnapshot()
                }
                binding.pillRam.text = "RAM ${Formatters.formatBytes(snap.availRamBytes)} free"
                delay(if (app.settingsStore.current.lowRamMode) 3000L else 1800L)
            }
        }
    }

    companion object {
        const val EXTRA_OPEN_TAB = "open_tab"
        private const val STATE_TAB = "state_tab"
        const val TAB_DASHBOARD = "dashboard"
        const val TAB_RAM = "ram"
        const val TAB_DRIVE = "drive"
        const val TAB_GPU = "gpu"
        const val TAB_AI = "ai"
        const val TAB_PLAYER = "player"
        const val TAB_PLAY = "play"
        const val TAB_SETTINGS = "settings"
    }
}
