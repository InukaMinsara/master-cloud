package com.mastercloud.car.core.network

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

enum class TransportType(val label: String) {
    WIFI("Wi-Fi"),
    CELLULAR("Cellular / Hotspot"),
    ETHERNET("Ethernet"),
    OTHER("Online"),
    OFFLINE("Offline"),
}

data class NetworkStatus(
    val isConnected: Boolean,
    val transport: TransportType,
    val isMetered: Boolean,
    val supabaseReachable: Boolean = false,
    val gatewayReachable: Boolean = false,
    val gatewayLatencyMs: Long? = null,
)

class NetworkMonitor(context: Context) {
    private val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
    private val _status = MutableStateFlow(readCurrentStatus())
    val status: StateFlow<NetworkStatus> = _status.asStateFlow()

    @Volatile
    private var registered = false

    private val callback = object : ConnectivityManager.NetworkCallback() {
        override fun onAvailable(network: Network) = refresh()
        override fun onLost(network: Network) = refresh()
        override fun onCapabilitiesChanged(network: Network, networkCapabilities: NetworkCapabilities) = refresh()
    }

    fun start() {
        if (registered || cm == null) return
        registered = true
        try {
            val req = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm.registerNetworkCallback(req, callback)
        } catch (_: Throwable) {
            registered = false
        }
    }

    fun stop() {
        if (!registered || cm == null) return
        registered = false
        try {
            cm.unregisterNetworkCallback(callback)
        } catch (_: Throwable) {
        }
    }

    fun refresh() {
        val current = _status.value
        val base = readCurrentStatus()
        _status.value = base.copy(
            supabaseReachable = if (base.isConnected) current.supabaseReachable else false,
            gatewayReachable = if (base.isConnected) current.gatewayReachable else false,
            gatewayLatencyMs = if (base.isConnected) current.gatewayLatencyMs else null,
        )
    }

    fun updateProbes(supabaseOk: Boolean, gatewayOk: Boolean, gatewayLatencyMs: Long?) {
        val cur = _status.value
        _status.value = cur.copy(
            supabaseReachable = supabaseOk,
            gatewayReachable = gatewayOk,
            gatewayLatencyMs = gatewayLatencyMs,
        )
    }

    private fun readCurrentStatus(): NetworkStatus {
        val network = cm?.activeNetwork ?: return NetworkStatus(false, TransportType.OFFLINE, false)
        val caps = cm.getNetworkCapabilities(network) ?: return NetworkStatus(false, TransportType.OFFLINE, false)
        val hasInternet = caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
        if (!hasInternet) return NetworkStatus(false, TransportType.OFFLINE, false)

        val transport = when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> TransportType.WIFI
            caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> TransportType.ETHERNET
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> TransportType.CELLULAR
            else -> TransportType.OTHER
        }
        val metered = cm.isActiveNetworkMetered
        return NetworkStatus(
            isConnected = true,
            transport = transport,
            isMetered = metered,
        )
    }
}
