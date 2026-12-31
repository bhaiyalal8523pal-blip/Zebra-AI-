package com.zyvrax.assistant.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object ZyvraColors {
    val VoidBlack = Color(0xFF040612)
    val DeepSurface = Color(0xFF0A0E24)
    val CardSurface = Color(0xFF101533)
    val DarkBlue = Color(0xFF1D4ED8)
    val ElectricBlue = Color(0xFF3B82F6)
    val RoyalPurple = Color(0xFF7C3AED)
    val SoftPurple = Color(0xFFC4B5FD)
    val NeonRose = Color(0xFFFF2A55)
    val MintGreen = Color(0xFF34D399)
    val TextPrimary = Color(0xFFF1F5F9)
    val TextMuted = Color(0xFF94A3B8)
    val BorderPurple = Color(0x4D8B5CF6)
    val BorderRose = Color(0x88FF2A55)
}

private val ZyvraColorScheme = darkColorScheme(
    primary = ZyvraColors.RoyalPurple,
    secondary = ZyvraColors.ElectricBlue,
    tertiary = ZyvraColors.NeonRose,
    background = ZyvraColors.VoidBlack,
    surface = ZyvraColors.DeepSurface,
    surfaceVariant = ZyvraColors.CardSurface,
    onPrimary = Color.White,
    onSecondary = Color.White,
    onBackground = ZyvraColors.TextPrimary,
    onSurface = ZyvraColors.TextPrimary
)

@Composable
fun ZyvraXTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = ZyvraColorScheme,
        content = content
    )
}
