package com.budgett.app.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp

enum class BudgettIconName { Home, People, Activity, Stats, Profile, Add, Back, Bell }

@Composable
fun BudgettIcon(name: BudgettIconName, color: Color, modifier: Modifier = Modifier.size(24.dp)) {
    Canvas(modifier) {
        val unit = size.minDimension / 24f
        fun point(x: Float, y: Float) = Offset(x * unit, y * unit)
        fun line(x1: Float, y1: Float, x2: Float, y2: Float) {
            drawLine(color, point(x1, y1), point(x2, y2), strokeWidth = 1.8f * unit)
        }
        fun poly(vararg coordinates: Float) {
            val path = Path().apply {
                moveTo(coordinates[0] * unit, coordinates[1] * unit)
                for (i in 2 until coordinates.size step 2) {
                    lineTo(coordinates[i] * unit, coordinates[i + 1] * unit)
                }
            }
            drawPath(path, color, style = Stroke(width = 1.8f * unit))
        }
        when (name) {
            BudgettIconName.Home -> {
                poly(3f, 11f, 12f, 3f, 21f, 11f)
                poly(6f, 10f, 6f, 21f, 18f, 21f, 18f, 10f)
                poly(10f, 21f, 10f, 15f, 14f, 15f, 14f, 21f)
            }
            BudgettIconName.People -> {
                drawCircle(color, 3f * unit, point(9f, 8f), style = Stroke(1.8f * unit))
                drawCircle(color, 2.5f * unit, point(17f, 9f), style = Stroke(1.8f * unit))
                poly(2f, 21f, 3f, 16f, 6f, 13f, 12f, 13f, 15f, 16f, 16f, 21f)
                poly(16f, 14f, 19f, 14f, 22f, 18f, 22f, 21f)
            }
            BudgettIconName.Activity -> {
                line(8f, 6f, 21f, 6f); line(8f, 12f, 21f, 12f); line(8f, 18f, 21f, 18f)
                for (y in listOf(6f, 12f, 18f)) drawCircle(color, 1.3f * unit, point(3f, y))
            }
            BudgettIconName.Stats -> {
                line(3f, 21f, 21f, 21f)
                line(6f, 18f, 6f, 12f); line(12f, 18f, 12f, 7f); line(18f, 18f, 18f, 3f)
            }
            BudgettIconName.Profile -> {
                drawCircle(color, 4f * unit, point(12f, 8f), style = Stroke(1.8f * unit))
                poly(4f, 21f, 5f, 17f, 8f, 14f, 16f, 14f, 19f, 17f, 20f, 21f)
            }
            BudgettIconName.Bell -> {
                poly(4f, 17f, 7f, 14f, 7f, 9f, 8f, 6f, 11f, 4f, 13f, 4f, 16f, 6f, 17f, 9f, 17f, 14f, 20f, 17f, 4f, 17f)
                poly(10f, 20f, 12f, 21f, 14f, 20f)
            }
            BudgettIconName.Add -> { line(12f, 4f, 12f, 20f); line(4f, 12f, 20f, 12f) }
            BudgettIconName.Back -> { line(4f, 12f, 20f, 12f); poly(11f, 5f, 4f, 12f, 11f, 19f) }
        }
    }
}
