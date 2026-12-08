package com.mastercloud.car.ui.widgets

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View
import androidx.core.content.ContextCompat
import com.mastercloud.car.R

/**
 * Ultra-lightweight automotive telemetry arc gauge (zero allocations in onDraw).
 */
class CircularMeterView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0,
) : View(context, attrs, defStyleAttr) {

    private var progressPct: Int = 0
    private var centerText: String = "0%"
    private var accentColor: Int = ContextCompat.getColor(context, R.color.accent_cyan)

    private val rect = RectF()
    private val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        color = ContextCompat.getColor(context, R.color.border_subtle)
    }
    private val arcPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        color = accentColor
    }
    private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        color = ContextCompat.getColor(context, R.color.text_primary)
        textAlign = Paint.Align.CENTER
        isFakeBoldText = true
    }

    fun setProgress(pct: Int, label: String = "$pct%", colorRes: Int? = null) {
        progressPct = pct.coerceIn(0, 100)
        centerText = label
        if (colorRes != null) {
            accentColor = ContextCompat.getColor(context, colorRes)
            arcPaint.color = accentColor
        }
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val size = minOf(width, height).toFloat()
        if (size <= 0f) return
        val stroke = (size * 0.11f).coerceAtLeast(6f)
        trackPaint.strokeWidth = stroke
        arcPaint.strokeWidth = stroke

        val half = stroke / 2f + 2f
        val left = (width - size) / 2f + half
        val top = (height - size) / 2f + half
        rect.set(left, top, left + size - 2f * half, top + size - 2f * half)

        canvas.drawArc(rect, 135f, 270f, false, trackPaint)
        val sweep = (progressPct / 100f) * 270f
        if (sweep > 0f) {
            canvas.drawArc(rect, 135f, sweep, false, arcPaint)
        }

        textPaint.textSize = size * 0.24f
        val textY = height / 2f - (textPaint.descent() + textPaint.ascent()) / 2f
        canvas.drawText(centerText, width / 2f, textY, textPaint)
    }
}
