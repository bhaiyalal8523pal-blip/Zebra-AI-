package com.zyvrax.assistant.ui.components

import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.rotate
import com.zyvrax.assistant.model.AgentState
import kotlin.math.sin

/**
 * Animated holographic upper-body female AI assistant avatar in deep midnight blue & purple.
 * Features breathing shoulders/torso, subtle head movement, periodic natural blinking,
 * expression state cues (listening, thinking, speaking), and real-time audio RMS lip sync.
 */
@Composable
fun FemaleAvatarCanvas(
    agentState: AgentState,
    voiceLevel: Float,
    modifier: Modifier = Modifier
) {
    val infinite = rememberInfiniteTransition(label = "avatarMotion")
    val timePhase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = 62.8318f,
        animationSpec = infiniteRepeatable(tween(24000, easing = LinearEasing), RepeatMode.Restart),
        label = "timePhase"
    )

    val blinkWave = sin(timePhase * 0.85f)
    val eyeOpen = if (blinkWave > 0.965f) 0.14f else 1f
    val breathOffset = sin(timePhase * 1.4f) * 3.5f
    val headTilt = when (agentState) {
        AgentState.LISTENING -> -3.8f + sin(timePhase * 0.9f) * 1.5f
        AgentState.THINKING, AgentState.PLANNING -> 4.2f + sin(timePhase * 1.1f) * 1.8f
        AgentState.SPEAKING -> sin(timePhase * 2.2f) * 2.5f
        else -> sin(timePhase * 0.6f) * 1.4f
    }

    val mouthOpenFactor = when {
        agentState == AgentState.SPEAKING -> (0.22f + voiceLevel * 0.78f).coerceIn(0.18f, 1f)
        voiceLevel > 0.12f -> (voiceLevel * 0.6f).coerceIn(0.1f, 0.7f)
        else -> 0.05f
    }

    Canvas(modifier = modifier.fillMaxSize()) {
        val w = size.width
        val h = size.height
        val cx = w * 0.5f

        // 1. Dark Blue & Soft Purple Holographic Aura (Zero pink sphere)
        val auraBrush = Brush.radialGradient(
            colors = listOf(
                Color(0x664F46E5),
                Color(0x447C3AED),
                Color(0x181D4ED8),
                Color.Transparent
            ),
            center = Offset(cx, h * 0.44f),
            radius = w * 0.55f
        )
        drawCircle(brush = auraBrush, radius = w * 0.55f, center = Offset(cx, h * 0.44f))

        // Base holographic glow platform
        drawOval(
            brush = Brush.horizontalGradient(
                colors = listOf(Color.Transparent, Color(0x883B82F6), Color(0x998B5CF6), Color.Transparent)
            ),
            topLeft = Offset(cx - w * 0.34f, h * 0.91f),
            size = Size(w * 0.68f, h * 0.07f)
        )

        // 2. Back Hairstyle Volume (Dark Indigo/Espresso Gloss)
        val headY = h * 0.34f + breathOffset * 0.45f
        val headW = w * 0.28f
        val headH = h * 0.31f

        val backHairPath = Path().apply {
            moveTo(cx - headW * 0.72f, headY - headH * 0.15f)
            cubicTo(
                cx - headW * 0.98f, headY + headH * 0.35f,
                cx - headW * 0.85f, headY + headH * 1.05f,
                cx - headW * 0.45f, headY + headH * 1.15f
            )
            lineTo(cx + headW * 0.45f, headY + headH * 1.15f)
            cubicTo(
                cx + headW * 0.85f, headY + headH * 1.05f,
                cx + headW * 0.98f, headY + headH * 0.35f,
                cx + headW * 0.72f, headY - headH * 0.15f
            )
            close()
        }
        drawPath(
            path = backHairPath,
            brush = Brush.verticalGradient(listOf(Color(0xFF141328), Color(0xFF1E1B4B), Color(0xFF0B1026)))
        )

        // 3. Upper Body: Shoulders, Modern Midnight-Blue Blazer & Violet Silk Blouse
        val shoulderY = h * 0.60f + breathOffset
        val torsoPath = Path().apply {
            moveTo(cx - w * 0.34f, h * 0.94f)
            cubicTo(
                cx - w * 0.33f, shoulderY + h * 0.04f,
                cx - w * 0.22f, shoulderY,
                cx - w * 0.09f, shoulderY - h * 0.02f
            )
            lineTo(cx + w * 0.09f, shoulderY - h * 0.02f)
            cubicTo(
                cx + w * 0.22f, shoulderY,
                cx + w * 0.33f, shoulderY + h * 0.04f,
                cx + w * 0.34f, h * 0.94f
            )
            close()
        }
        drawPath(
            path = torsoPath,
            brush = Brush.verticalGradient(listOf(Color(0xFF141E46), Color(0xFF0E1636), Color(0xFF080D22)))
        )
        drawPath(
            path = torsoPath,
            color = Color(0x886366F1),
            style = Stroke(width = 2.2f)
        )

        // V-Neck Purple Silk Inner Blouse
        val blousePath = Path().apply {
            moveTo(cx - w * 0.10f, shoulderY + h * 0.01f)
            lineTo(cx, shoulderY + h * 0.20f)
            lineTo(cx + w * 0.10f, shoulderY + h * 0.01f)
            close()
        }
        drawPath(
            path = blousePath,
            brush = Brush.verticalGradient(listOf(Color(0xFF6D28D9), Color(0xFF3B0764)))
        )

        // Gesturing Forearms (gentle motion while speaking)
        val gestureLift = if (agentState == AgentState.SPEAKING) sin(timePhase * 2.5f) * 8f else 0f
        drawRoundRect(
            color = Color(0xFF16204A),
            topLeft = Offset(cx - w * 0.35f, shoulderY + h * 0.10f - gestureLift),
            size = Size(w * 0.09f, h * 0.21f),
            cornerRadius = CornerRadius(18f, 18f)
        )
        drawRoundRect(
            color = Color(0xFF16204A),
            topLeft = Offset(cx + w * 0.26f, shoulderY + h * 0.10f + gestureLift * 0.6f),
            size = Size(w * 0.09f, h * 0.21f),
            cornerRadius = CornerRadius(18f, 18f)
        )

        // 4. Neck
        drawRoundRect(
            brush = Brush.verticalGradient(listOf(Color(0xFFD89E7E), Color(0xFFECA888))),
            topLeft = Offset(cx - headW * 0.22f, headY + headH * 0.42f),
            size = Size(headW * 0.44f, headH * 0.48f),
            cornerRadius = CornerRadius(16f, 16f)
        )

        // 5. Head, Hair Fringe, Eyes, Brows, Nose & Lip-Synced Mouth
        rotate(degrees = headTilt, pivot = Offset(cx, headY)) {
            // Oval Feminine Face
            drawOval(
                brush = Brush.radialGradient(
                    colors = listOf(Color(0xFFF6C2A3), Color(0xFFE7AA88), Color(0xFFCF8C6C)),
                    center = Offset(cx, headY - headH * 0.05f),
                    radius = headW * 0.9f
                ),
                topLeft = Offset(cx - headW * 0.50f, headY - headH * 0.52f),
                size = Size(headW, headH * 1.04f)
            )

            // Cheek highlight
            drawOval(
                color = Color(0x28F472B6),
                topLeft = Offset(cx - headW * 0.36f, headY + headH * 0.04f),
                size = Size(headW * 0.20f, headH * 0.10f)
            )
            drawOval(
                color = Color(0x28F472B6),
                topLeft = Offset(cx + headW * 0.16f, headY + headH * 0.04f),
                size = Size(headW * 0.20f, headH * 0.10f)
            )

            // Eyes (sclera + dark iris + specular glint + blinking eyelid)
            val eyeY = headY - headH * 0.05f
            val eyeDX = headW * 0.19f
            val eyeW = headW * 0.17f
            val eyeH = headH * 0.095f * eyeOpen
            listOf(-1f, 1f).forEach { side ->
                val ex = cx + side * eyeDX
                drawOval(
                    color = Color(0xFFF8FAFC),
                    topLeft = Offset(ex - eyeW / 2f, eyeY - eyeH / 2f),
                    size = Size(eyeW, eyeH)
                )
                if (eyeOpen > 0.35f) {
                    drawCircle(
                        color = Color(0xFF2E1E4E),
                        radius = eyeW * 0.30f,
                        center = Offset(ex, eyeY)
                    )
                    drawCircle(
                        color = Color(0xFF090814),
                        radius = eyeW * 0.16f,
                        center = Offset(ex, eyeY)
                    )
                    drawCircle(
                        color = Color.White,
                        radius = eyeW * 0.09f,
                        center = Offset(ex - eyeW * 0.10f, eyeY - eyeW * 0.10f)
                    )
                }
                // Lashes / upper lid arc
                drawLine(
                    color = Color(0xFF1E1B4B),
                    start = Offset(ex - eyeW * 0.55f, eyeY - eyeH * 0.35f),
                    end = Offset(ex + eyeW * 0.55f, eyeY - eyeH * 0.35f),
                    strokeWidth = 3f,
                    cap = StrokeCap.Round
                )
                // Eyebrow
                val browLift = if (agentState == AgentState.LISTENING) -4f else 0f
                drawLine(
                    color = Color(0xFF231F3E),
                    start = Offset(ex - eyeW * 0.6f, eyeY - headH * 0.11f + browLift),
                    end = Offset(ex + eyeW * 0.6f, eyeY - headH * 0.13f + browLift),
                    strokeWidth = 3.2f,
                    cap = StrokeCap.Round
                )
            }

            // Subtle nose contour
            drawLine(
                color = Color(0x55A05A40),
                start = Offset(cx, headY - headH * 0.02f),
                end = Offset(cx - 2f, headY + headH * 0.13f),
                strokeWidth = 2.4f,
                cap = StrokeCap.Round
            )

            // Lip-Synced Mouth (upper/lower lips + aperture)
            val mouthY = headY + headH * 0.25f
            val mouthW = headW * 0.28f
            val apertureH = headH * 0.12f * mouthOpenFactor
            if (mouthOpenFactor > 0.12f) {
                drawOval(
                    color = Color(0xFF4A1525),
                    topLeft = Offset(cx - mouthW * 0.45f, mouthY - apertureH * 0.3f),
                    size = Size(mouthW * 0.90f, apertureH)
                )
                drawOval(
                    color = Color(0xFFE11D48).copy(alpha = 0.72f),
                    topLeft = Offset(cx - mouthW * 0.52f, mouthY - apertureH * 0.38f),
                    size = Size(mouthW * 1.04f, apertureH + 5f),
                    style = Stroke(width = 3.2f)
                )
            } else {
                val smilePath = Path().apply {
                    moveTo(cx - mouthW * 0.5f, mouthY)
                    quadraticBezierTo(cx, mouthY + 6f, cx + mouthW * 0.5f, mouthY)
                }
                drawPath(
                    path = smilePath,
                    color = Color(0xFFBE4B65),
                    style = Stroke(width = 3.8f, cap = StrokeCap.Round)
                )
            }

            // Sleek Crown Hair Part & Forehead Swept Bangs
            val crownPath = Path().apply {
                moveTo(cx - headW * 0.56f, headY - headH * 0.08f)
                cubicTo(
                    cx - headW * 0.52f, headY - headH * 0.65f,
                    cx + headW * 0.52f, headY - headH * 0.65f,
                    cx + headW * 0.56f, headY - headH * 0.08f
                )
                cubicTo(
                    cx + headW * 0.32f, headY - headH * 0.36f,
                    cx - headW * 0.08f, headY - headH * 0.26f,
                    cx - headW * 0.56f, headY - headH * 0.08f
                )
                close()
            }
            drawPath(
                path = crownPath,
                brush = Brush.verticalGradient(listOf(Color(0xFF1F1D3A), Color(0xFF121024)))
            )

            // Futuristic Ear Cuff Accent (blue/purple glow)
            drawCircle(
                color = Color(0xFF8B5CF6),
                radius = 4.5f,
                center = Offset(cx + headW * 0.49f, headY + headH * 0.05f)
            )
            drawCircle(
                color = Color(0xFF38BDF8),
                radius = 4.5f,
                center = Offset(cx - headW * 0.49f, headY + headH * 0.05f)
            )
        }
    }
}
