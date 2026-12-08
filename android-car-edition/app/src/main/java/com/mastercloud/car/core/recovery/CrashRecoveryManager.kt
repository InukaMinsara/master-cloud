package com.mastercloud.car.core.recovery

import android.content.Context
import com.mastercloud.car.core.data.AppDatabase
import com.mastercloud.car.core.data.DiagnosticLogEntity
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.io.File
import java.io.PrintWriter
import java.io.StringWriter
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class CrashRecoveryManager(
    private val context: Context,
    private val db: AppDatabase,
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val logFile = File(context.filesDir, "car_diagnostics.log")

    @Volatile
    private var installed = false

    fun installUncaughtHandler() {
        if (installed) return
        installed = true
        val prev = Thread.getDefaultUncaughtExceptionHandler()
        Thread.setDefaultUncaughtExceptionHandler { thread, throwable ->
            try {
                val sw = StringWriter()
                throwable.printStackTrace(PrintWriter(sw))
                val msg = "Uncaught exception on ${thread.name}: ${throwable.message}\n${sw.toString().take(1500)}"
                appendFileLine("ERROR", "CrashHandler", msg)
            } catch (_: Throwable) {
            } finally {
                prev?.uncaughtException(thread, throwable)
            }
        }
    }

    fun log(level: String, tag: String, message: String) {
        appendFileLine(level, tag, message)
        scope.launch {
            try {
                db.diagnosticLogDao().insert(
                    DiagnosticLogEntity(
                        level = level,
                        tag = tag,
                        message = message.take(1200),
                        timestamp = System.currentTimeMillis()
                    )
                )
                db.diagnosticLogDao().pruneOld()
            } catch (_: Throwable) {
            }
        }
    }

    fun readCrashFileText(): String {
        return try {
            if (logFile.exists()) logFile.readText().takeLast(32_000) else "No diagnostic log file recorded yet."
        } catch (_: Throwable) {
            "Unable to read diagnostic log file."
        }
    }

    fun clearLogs() {
        try {
            if (logFile.exists()) logFile.writeText("")
        } catch (_: Throwable) {
        }
        scope.launch {
            try {
                db.diagnosticLogDao().clearAll()
            } catch (_: Throwable) {
            }
        }
    }

    @Synchronized
    private fun appendFileLine(level: String, tag: String, message: String) {
        try {
            if (logFile.exists() && logFile.length() > 262_144L) {
                val tail = logFile.readText().takeLast(65_536)
                logFile.writeText(tail)
            }
            val ts = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US).format(Date())
            logFile.appendText("[$ts] [$level] [$tag] $message\n")
        } catch (_: Throwable) {
        }
    }
}
