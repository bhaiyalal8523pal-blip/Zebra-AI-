package com.zyvrax.assistant.modules

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.ColorMatrix
import android.graphics.ColorMatrixColorFilter
import android.graphics.Paint
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import com.zyvrax.assistant.model.MediaEditParams
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import kotlin.math.min

object MediaAndBitmapStudio {
    fun decodeUriToBitmap(resolver: ContentResolver, uri: Uri, maxDim: Int = 1024): Bitmap? {
        val raw = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it) } ?: return null
        val scale = if (raw.width > maxDim || raw.height > maxDim) {
            min(maxDim.toFloat() / raw.width, maxDim.toFloat() / raw.height)
        } else 1f
        return if (scale < 1f) {
            Bitmap.createScaledBitmap(
                raw,
                (raw.width * scale).toInt().coerceAtLeast(1),
                (raw.height * scale).toInt().coerceAtLeast(1),
                true
            )
        } else raw
    }

    fun bitmapToBase64DataUrl(bitmap: Bitmap, quality: Int = 85): String {
        val baos = ByteArrayOutputStream()
        bitmap.compress(Bitmap.CompressFormat.JPEG, quality, baos)
        val b64 = Base64.encodeToString(baos.toByteArray(), Base64.NO_WRAP)
        return "data:image/jpeg;base64,$b64"
    }

    fun applyEdits(
        source: Bitmap,
        params: MediaEditParams,
        scaleMultiplier: Int = 1,
        cropSquare: Boolean = false
    ): Bitmap {
        val srcW = source.width
        val srcH = source.height
        val side = if (cropSquare) min(srcW, srcH) else srcW
        val targetW = (side * scaleMultiplier).coerceAtLeast(1)
        val targetH = ((if (cropSquare) side else srcH) * scaleMultiplier).coerceAtLeast(1)

        val out = Bitmap.createBitmap(targetW, targetH, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val bgColor = runCatching { Color.parseColor(params.bgReplaceHex) }.getOrDefault(Color.parseColor("#0F172A"))
        canvas.drawColor(bgColor)

        val cm = ColorMatrix()
        val satMatrix = ColorMatrix().apply { setSaturation(params.saturate / 100f) }
        cm.postConcat(satMatrix)

        val c = params.contrast / 100f
        val b = (params.brightness - 100f) * 2.55f
        val t = (1f - c) * 128f + b
        cm.postConcat(
            ColorMatrix(
                floatArrayOf(
                    c, 0f, 0f, 0f, t,
                    0f, c, 0f, 0f, t,
                    0f, 0f, c, 0f, t,
                    0f, 0f, 0f, 1f, 0f
                )
            )
        )

        if (params.sepia > 0f) {
            val s = (params.sepia / 100f).coerceIn(0f, 1f)
            val inv = 1f - s
            cm.postConcat(
                ColorMatrix(
                    floatArrayOf(
                        inv + 0.393f * s, 0.769f * s, 0.189f * s, 0f, 0f,
                        0.349f * s, inv + 0.686f * s, 0.168f * s, 0f, 0f,
                        0.272f * s, 0.534f * s, inv + 0.131f * s, 0f, 0f,
                        0f, 0f, 0f, 1f, 0f
                    )
                )
            )
        }

        val sx = if (cropSquare) (srcW - side) / 2 else 0
        val sy = if (cropSquare) (srcH - side) / 2 else 0
        val srcRect = android.graphics.Rect(sx, sy, sx + side, sy + (if (cropSquare) side else srcH))
        val dstRect = android.graphics.Rect(0, 0, targetW, targetH)

        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply {
            colorFilter = ColorMatrixColorFilter(cm)
        }
        canvas.drawBitmap(source, srcRect, dstRect, paint)

        if (params.removeDarkBg) {
            val pixels = IntArray(targetW * targetH)
            out.getPixels(pixels, 0, targetW, 0, 0, targetW, targetH)
            for (i in pixels.indices) {
                val px = pixels[i]
                if (Color.red(px) < 28 && Color.green(px) < 28 && Color.blue(px) < 28) {
                    pixels[i] = bgColor
                }
            }
            out.setPixels(pixels, 0, targetW, 0, 0, targetW, targetH)
        }

        val caption = params.captionText.trim()
        if (caption.isNotEmpty()) {
            val barH = (targetH * 0.12f).coerceIn(40f, 88f)
            val barPaint = Paint().apply { color = Color.argb(190, 4, 6, 18) }
            canvas.drawRect(0f, targetH - barH, targetW.toFloat(), targetH.toFloat(), barPaint)

            val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                color = Color.parseColor("#E9D5FF")
                textSize = (targetW * 0.032f).coerceIn(18f, 44f)
                textAlign = Paint.Align.CENTER
                isFakeBoldText = true
            }
            val yText = targetH - barH / 2f - (textPaint.descent() + textPaint.ascent()) / 2f
            canvas.drawText(caption, targetW / 2f, yText, textPaint)
        }

        return out
    }

    fun shareTextFile(context: Context, filename: String, content: String, mimeType: String) {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(dir, filename)
        file.writeText(content)
        shareFile(context, file, mimeType)
    }

    fun shareBitmapPng(context: Context, filename: String, bitmap: Bitmap) {
        val dir = File(context.cacheDir, "exports").apply { mkdirs() }
        val file = File(dir, filename)
        FileOutputStream(file).use { out ->
            bitmap.compress(Bitmap.CompressFormat.PNG, 100, out)
        }
        shareFile(context, file, "image/png")
    }

    private fun shareFile(context: Context, file: File, mimeType: String) {
        val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = mimeType
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        val chooser = Intent.createChooser(shareIntent, "Export from ZYVRA X").apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        context.startActivity(chooser)
    }
}
