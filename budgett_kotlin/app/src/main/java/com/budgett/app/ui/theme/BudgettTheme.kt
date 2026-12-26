package com.budgett.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object BudgettColors {
    val Background = Color(0xFF0A0A0B)
    val Surface = Color(0xFF161618)
    val Raised = Color(0xFF202023)
    val Divider = Color(0xFF303034)
    val Text = Color(0xFFF3F1EB)
    val SecondaryText = Color(0xFFAAA8A2)
    val MutedText = Color(0xFF817F7A)
    val Gold = Color(0xFFC9AC72)
    val OnGold = Color(0xFF17130B)
    val Income = Color(0xFF8DC9A3)
    val Expense = Color(0xFFE59A90)
    val Warning = Color(0xFFD8B66A)
}

object BudgettSpace {
    val xs = 4.dp
    val sm = 8.dp
    val md = 12.dp
    val lg = 16.dp
    val xl = 24.dp
    val xxl = 32.dp
    val screen = 20.dp
}

private val DarkColors = darkColorScheme(
    primary = BudgettColors.Gold,
    onPrimary = BudgettColors.OnGold,
    secondary = BudgettColors.Gold,
    onSecondary = BudgettColors.OnGold,
    background = BudgettColors.Background,
    onBackground = BudgettColors.Text,
    surface = BudgettColors.Surface,
    onSurface = BudgettColors.Text,
    surfaceVariant = BudgettColors.Raised,
    onSurfaceVariant = BudgettColors.SecondaryText,
    outline = BudgettColors.Divider,
    error = BudgettColors.Expense,
)

private val BudgettTypography = Typography(
    displayLarge = TextStyle(fontSize = 44.sp, lineHeight = 52.sp, fontWeight = FontWeight.SemiBold),
    headlineLarge = TextStyle(fontSize = 28.sp, lineHeight = 36.sp, fontWeight = FontWeight.SemiBold),
    titleLarge = TextStyle(fontSize = 20.sp, lineHeight = 26.sp, fontWeight = FontWeight.SemiBold),
    titleMedium = TextStyle(fontSize = 16.sp, lineHeight = 22.sp, fontWeight = FontWeight.Medium),
    bodyLarge = TextStyle(fontSize = 16.sp, lineHeight = 24.sp),
    bodyMedium = TextStyle(fontSize = 14.sp, lineHeight = 20.sp),
    labelSmall = TextStyle(fontSize = 12.sp, lineHeight = 16.sp, fontWeight = FontWeight.Medium),
)

@Composable
fun BudgettTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = DarkColors, typography = BudgettTypography, content = content)
}
