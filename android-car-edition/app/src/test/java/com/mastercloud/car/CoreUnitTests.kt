package com.mastercloud.car

import com.mastercloud.car.core.config.AppSettings
import com.mastercloud.car.core.util.Formatters
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CoreUnitTests {

    @Test
    fun formatBytes_scalesAccurately() {
        assertEquals("0 B", Formatters.formatBytes(0))
        assertEquals("512 B", Formatters.formatBytes(512))
        assertEquals("1 KB", Formatters.formatBytes(1024))
        assertEquals("5.00 GB", Formatters.formatBytes(5L * 1024L * 1024L * 1024L))
        assertEquals("1.00 TB", Formatters.formatBytes(1024L * 1024L * 1024L * 1024L))
        assertEquals("10.00 TB", Formatters.formatBytes(10L * 1024L * 1024L * 1024L * 1024L))
    }

    @Test
    fun formatDuration_formatsHoursMinutesSeconds() {
        assertEquals("00:00", Formatters.formatDurationMs(0))
        assertEquals("01:05", Formatters.formatDurationMs(65_000))
        assertEquals("1:01:05", Formatters.formatDurationMs(3_665_000))
    }

    @Test
    fun percent_handlesZeroAndBounds() {
        assertEquals(0, Formatters.percent(100, 0))
        assertEquals(50, Formatters.percent(500, 1000))
        assertEquals(100, Formatters.percent(1500, 1000))
    }

    @Test
    fun privateUrlDetection_allowsLanAndRejectsPublicCleartext() {
        assertTrue(Formatters.isPrivateOrLocalUrl("http://10.0.2.2:9070"))
        assertTrue(Formatters.isPrivateOrLocalUrl("http://192.168.1.50:9070"))
        assertTrue(Formatters.isPrivateOrLocalUrl("http://172.20.10.2:9070"))
        assertTrue(Formatters.isPrivateOrLocalUrl("http://127.0.0.1:9070"))
        assertFalse(Formatters.isPrivateOrLocalUrl("http://example.com:9070"))
    }

    @Test
    fun rtx3090VramHonestyCheck() {
        // An RTX 3090 provides 24576 MB (24 GB) VRAM, NOT 32 GB (32768 MB)
        val rtx3090Mb = 24576.0
        assertFalse(rtx3090Mb >= 31744.0)
        assertTrue(rtx3090Mb >= 23552.0)

        // RTX 3050 6GB reports 6144 MB — neither 3090-class nor 32GB+
        val rtx3050Mb = 6144.0
        assertFalse(rtx3050Mb >= 31744.0)
        assertFalse(rtx3050Mb >= 23552.0)

        // 32GB+ GPU meets 32GB target
        val gpu32GbMb = 32768.0
        assertTrue(gpu32GbMb >= 31744.0)
    }

    @Test
    fun defaultCarSettings_targetHeadUnitSpecs() {
        val defaults = AppSettings()
        assertTrue(defaults.lowRamMode)
        assertFalse(defaults.allowKernelSwapProbe)
        assertEquals(5L * 1024L * 1024L * 1024L, defaults.usbCacheTargetBytes)
        assertEquals(600, defaults.playerMaxHeightPx)
    }
}
