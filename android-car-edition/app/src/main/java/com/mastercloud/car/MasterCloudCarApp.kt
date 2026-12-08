package com.mastercloud.car

import android.app.Application
import android.content.ComponentCallbacks2
import android.content.Context
import android.content.res.Configuration
import com.mastercloud.car.core.api.GatewayClient
import com.mastercloud.car.core.api.SupabaseClient
import com.mastercloud.car.core.cache.CacheManager
import com.mastercloud.car.core.config.AppSettingsStore
import com.mastercloud.car.core.data.AppDatabase
import com.mastercloud.car.core.network.NetworkMonitor
import com.mastercloud.car.core.perf.TurboAcceleratorEngine
import com.mastercloud.car.core.recovery.CrashRecoveryManager
import com.mastercloud.car.core.security.SecureVault
import com.mastercloud.car.core.system.SystemResourceMonitor
import com.mastercloud.car.core.usb.UsbStorageManager
import com.mastercloud.car.core.work.TransferWorker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.launch

class MasterCloudCarApp : Application() {

    val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    // Lazy core services keep cold-start footprint minimal on 2GB RAM head unit
    val settingsStore: AppSettingsStore by lazy { AppSettingsStore(this) }
    val secureVault: SecureVault by lazy { SecureVault(this) }
    val database: AppDatabase by lazy { AppDatabase.getInstance(this) }
    val crashRecovery: CrashRecoveryManager by lazy { CrashRecoveryManager(this, database) }
    val resourceMonitor: SystemResourceMonitor by lazy { SystemResourceMonitor(this) }
    val networkMonitor: NetworkMonitor by lazy { NetworkMonitor(this) }
    val usbStorageManager: UsbStorageManager by lazy { UsbStorageManager(this, settingsStore, resourceMonitor) }
    val cacheManager: CacheManager by lazy { CacheManager(this, settingsStore, usbStorageManager) }
    val supabaseClient: SupabaseClient by lazy { SupabaseClient(this, settingsStore, secureVault, crashRecovery) }
    val gatewayClient: GatewayClient by lazy { GatewayClient(settingsStore, secureVault, crashRecovery) }
    val turboEngine: TurboAcceleratorEngine by lazy {
        TurboAcceleratorEngine(this, settingsStore, cacheManager, supabaseClient, gatewayClient, crashRecovery, appScope)
    }

    private val _lowMemoryEvents = MutableSharedFlow<Int>(extraBufferCapacity = 8)
    val lowMemoryEvents = _lowMemoryEvents.asSharedFlow()

    override fun onCreate() {
        super.onCreate()
        crashRecovery.installUncaughtHandler()
        networkMonitor.start()
        usbStorageManager.registerListeners()
        turboEngine.warmAllAsync()
        crashRecovery.log("INFO", "AppLifecycle", "MASTER CLOUD - CAR EDITION started (lowRamMode=${settingsStore.current.lowRamMode})")

        // Automatic transfer recovery after unexpected ignition / power cut
        if (settingsStore.current.autoRecoverTransfers && !settingsStore.current.offlineMode) {
            appScope.launch {
                runCatching {
                    val recoverable = database.transferDao().getPendingOrRecoverable()
                    for (job in recoverable) {
                        if (job.status == "RUNNING" || job.status == "PAUSED" || job.status == "QUEUED") {
                            TransferWorker.enqueue(this@MasterCloudCarApp, job.id)
                        }
                    }
                    if (recoverable.isNotEmpty()) {
                        crashRecovery.log("INFO", "Recovery", "Re-queued ${recoverable.size} interrupted transfer(s)")
                    }
                }
            }
        }
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        cacheManager.onTrimMemory(level)
        _lowMemoryEvents.tryEmit(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_CRITICAL) {
            crashRecovery.log("WARN", "MemoryGuard", "TRIM_MEMORY_RUNNING_CRITICAL ($level) - evicted caches")
        }
    }

    override fun onLowMemory() {
        super.onLowMemory()
        cacheManager.onTrimMemory(ComponentCallbacks2.TRIM_MEMORY_COMPLETE)
        _lowMemoryEvents.tryEmit(ComponentCallbacks2.TRIM_MEMORY_COMPLETE)
        crashRecovery.log("WARN", "MemoryGuard", "onLowMemory() triggered on 2GB head unit")
    }

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
    }

    override fun onTerminate() {
        usbStorageManager.unregisterListeners()
        networkMonitor.stop()
        super.onTerminate()
    }

    companion object {
        fun from(context: Context): MasterCloudCarApp = context.applicationContext as MasterCloudCarApp
    }
}
