package com.mastercloud.car.ui.widgets

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat
import com.mastercloud.car.R
import kotlin.math.abs

/**
 * Low-CPU Canvas audio waveform bar visualizer.
 * Renders real Android AudioFX Visualizer bytes when available, or a lightweight idle rail when paused/Low-RAM.
 */
class AudioVisualizerView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0,
) : View(context, attrs, defStyleAttr) {

    private val barCount = 24
    private val barValues = FloatArray(barCount)
    private val barRect = RectF()
    private val barPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ContextCompat.getColor(context, R.color.accent_cyan)
    }
    private val idlePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ContextCompat.getColor(context, R.color.border_subtle)
    }

    fun updateWaveform(waveform: ByteArray, isPlaying: Boolean) {
        if (!isPlaying) {
            barValues.fill(0.08f)
            invalidate()
            return
        }
        if (waveform.isNotEmpty()) {
            val step = (waveform.size / barCount).coerceAtLeast(1)
            for (i in 0 until barCount) {
                val sample = waveform[(i * step).coerceAtMost(waveform.lastIndex)].toInt() and 0xFF
                val norm = (abs(sample - 128) / 128f).coerceIn(0.08f, 1.0f)
                barValues[i] = barValues[i] * 0.45f + norm * 0.55f
            }
        } else {
            // Minimal fallback curve if AudioFX Visualizer is restricted on head unit HAL
            val t = (System.currentTimeMillis() / 180L).toInt()
            for (i in 0 until barCount) {
                barValues[i] = 0.22f + (((t + i * 3) % 7) / 10f)
            }
        }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        val slotW = w / barCount
        val barW = (slotW * 0.62f).coerceAtLeast(4f)
        for (i in 0 until barCount) {
            val frac = barValues[i].coerceIn(0.08f, 1.0f)
            val barH = (h * frac).coerceAtLeast(4f)
            val left = i * slotW + (slotW - barW) / 2f
            val top = h - barH
            barRect.set(left, top, left + barW, h)
            canvas.drawRoundRect(barRect, 4f, 4f, if (frac > 0.1f) barPaint else idlePaint)
        }
    }
}
