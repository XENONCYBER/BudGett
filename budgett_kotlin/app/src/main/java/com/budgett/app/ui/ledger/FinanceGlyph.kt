package com.budgett.app.ui.ledger

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.budgett.app.ui.theme.BudgettColors

/** Small vector symbols for common categories and account types. */
@Composable
fun FinanceGlyph(key: String, tint: String? = null) {
    Canvas(Modifier.size(42.dp).background(BudgettColors.Raised, RoundedCornerShape(12.dp))) {
        val scale = size.minDimension / 24f
        val color = tint?.let { runCatching { androidx.compose.ui.graphics.Color(android.graphics.Color.parseColor(it)) }.getOrNull() }
            ?: BudgettColors.Accent
        fun p(x: Float, y: Float) = Offset(x * scale, y * scale)
        fun line(a: Float, b: Float, c: Float, d: Float) = drawLine(color, p(a, b), p(c, d), 1.4f * scale)
        fun circle(x: Float, y: Float, r: Float) = drawCircle(color, r * scale, p(x, y), style = Stroke(1.4f * scale))
        fun path(vararg xy: Float) {
            val shape = Path().apply {
                moveTo(xy[0] * scale, xy[1] * scale)
                for (i in 2 until xy.size step 2) lineTo(xy[i] * scale, xy[i + 1] * scale)
            }
            drawPath(shape, color, style = Stroke(1.4f * scale))
        }
        when (key) {
            "food", "groceries" -> {
                line(8f, 5f, 8f, 19f); line(5f, 5f, 5f, 10f); line(11f, 5f, 11f, 10f)
                line(5f, 10f, 11f, 10f); path(18f, 5f, 15f, 11f, 18f, 11f, 18f, 19f)
            }
            "transport", "travel" -> {
                path(5f, 15f, 5f, 11f, 8f, 7f, 16f, 7f, 19f, 11f, 19f, 15f, 5f, 15f)
                circle(8f, 17f, 1.5f); circle(16f, 17f, 1.5f)
            }
            "bank" -> {
                path(4f, 9f, 12f, 5f, 20f, 9f, 4f, 9f)
                for (x in listOf(7f, 12f, 17f)) line(x, 11f, x, 17f)
                line(4f, 19f, 20f, 19f)
            }
            "shopping" -> {
                path(4f, 6f, 7f, 6f, 9f, 15f, 18f, 15f, 20f, 9f, 8f, 9f)
                circle(10f, 19f, 1.5f); circle(17f, 19f, 1.5f)
            }
            "education" -> {
                path(3f, 10f, 12f, 5f, 21f, 10f, 12f, 15f, 3f, 10f)
                path(7f, 13f, 7f, 17f, 12f, 19f, 17f, 17f, 17f, 13f)
            }
            "health" -> path(4f, 12f, 8f, 12f, 10f, 7f, 13f, 17f, 16f, 12f, 20f, 12f)
            "rent" -> { path(4f, 11f, 12f, 5f, 20f, 11f); path(7f, 10f, 7f, 19f, 17f, 19f, 17f, 10f) }
            else -> {
                path(5f, 8f, 19f, 8f, 19f, 17f, 5f, 17f, 5f, 8f)
                line(6f, 11f, 18f, 11f); circle(15f, 14f, 1f)
            }
        }
    }
}

@Composable
fun CategoryGlyph(id: String, categories: List<com.budgett.app.domain.Category>) {
    val category = categories.find { it.id == id }
    val custom = category?.takeIf { id.startsWith("custom_") }
    val tint = custom?.color ?: when (id) {
        "food", "travel" -> "#FFB68F"
        "transport", "utilities" -> "#8FCDE6"
        "shopping", "health" -> "#F5B7CE"
        "groceries" -> "#A6D48E"
        else -> "#D0BCFF"
    }
    FinanceGlyph(custom?.icon ?: id, tint)
}
