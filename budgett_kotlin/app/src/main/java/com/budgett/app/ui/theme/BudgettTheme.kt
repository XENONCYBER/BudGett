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
    val Background = Color(0xFF141218)
    val Surface = Color(0xFF1D1B22)
    val Raised = Color(0xFF282530)
    val Divider = Color(0xFF49454F)
    val Text = Color(0xFFE6E0E9)
    val SecondaryText = Color(0xFFCAC4D0)
    val MutedText = Color(0xFFA59EAC)
    val Accent = Color(0xFFD0BCFF)
    val OnAccent = Color(0xFF381E72)
    val Income = Color(0xFFA6D48E)
    val Expense = Color(0xFFFFB4AB)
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
    primary = BudgettColors.Accent,
    onPrimary = BudgettColors.OnAccent,
    primaryContainer = Color(0xFF4F378B),
    onPrimaryContainer = Color(0xFFEADDFF),
    secondaryContainer = Color(0xFF414B14),
    onSecondaryContainer = Color(0xFFE2F3A2),
    tertiary = Color(0xFFFFB68F),
    secondary = Color(0xFFCBDD87),
    onSecondary = Color(0xFF2C3400),
    background = BudgettColors.Background,
    onBackground = BudgettColors.Text,
    surface = BudgettColors.Surface,
    onSurface = BudgettColors.Text,
    surfaceVariant = BudgettColors.Raised,
    onSurfaceVariant = BudgettColors.SecondaryText,
    outlineVariant = BudgettColors.Divider,
    outline = BudgettColors.MutedText,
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
