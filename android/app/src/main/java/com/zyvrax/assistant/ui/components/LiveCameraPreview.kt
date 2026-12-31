package com.zyvrax.assistant.ui.components

import android.graphics.Bitmap
import android.graphics.Matrix
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.zyvrax.assistant.ui.theme.ZyvraColors

class CameraCaptureBridge {
    var captureAction: ((onBitmap: (Bitmap) -> Unit, onError: (String) -> Unit) -> Unit)? = null

    fun triggerCapture(onBitmap: (Bitmap) -> Unit, onError: (String) -> Unit) {
        captureAction?.invoke(onBitmap, onError) ?: onError("Camera preview not ready yet.")
    }
}

@Composable
fun LiveCameraPreview(
    active: Boolean,
    useRearCamera: Boolean,
    zoomLevel: Float,
    torchEnabled: Boolean,
    bridge: CameraCaptureBridge,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var boundCamera by remember { mutableStateOf<Camera?>(null) }

    Box(
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0xFF050713)),
        contentAlignment = Alignment.Center
    ) {
        if (!active) {
            Text(
                text = "Camera OFF — Tap Start Camera to analyze visible frame",
                color = ZyvraColors.TextMuted,
                fontSize = 12.sp,
                modifier = Modifier.padding(16.dp)
            )
        } else {
            val previewView = remember { PreviewView(context) }

            DisposableEffect(active, useRearCamera) {
                val future = ProcessCameraProvider.getInstance(context)
                val executor = ContextCompat.getMainExecutor(context)
                val listener = Runnable {
                    runCatching {
                        val provider = future.get()
                        val preview = Preview.Builder().build().also {
                            it.surfaceProvider = previewView.surfaceProvider
                        }
                        val capture = ImageCapture.Builder()
                            .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                            .build()
                        val selector = if (useRearCamera) {
                            CameraSelector.DEFAULT_BACK_CAMERA
                        } else {
                            CameraSelector.DEFAULT_FRONT_CAMERA
                        }
                        provider.unbindAll()
                        val camera = provider.bindToLifecycle(lifecycleOwner, selector, preview, capture)
                        boundCamera = camera

                        bridge.captureAction = { onBitmap, onError ->
                            capture.takePicture(
                                executor,
                                object : ImageCapture.OnImageCapturedCallback() {
                                    override fun onCaptureSuccess(image: ImageProxy) {
                                        runCatching {
                                            val bmp = imageProxyToRotatedBitmap(image)
                                            image.close()
                                            onBitmap(bmp)
                                        }.onFailure { err ->
                                            image.close()
                                            onError(err.message ?: "Frame conversion failed")
                                        }
                                    }

                                    override fun onError(exception: ImageCaptureException) {
                                        onError(exception.message ?: "Camera capture error")
                                    }
                                }
                            )
                        }
                    }
                }
                future.addListener(listener, executor)

                onDispose {
                    bridge.captureAction = null
                    runCatching { future.get().unbindAll() }
                    boundCamera = null
                }
            }

            LaunchedEffect(zoomLevel, boundCamera) {
                boundCamera?.cameraControl?.setZoomRatio(zoomLevel.coerceIn(1f, 3f))
            }
            LaunchedEffect(torchEnabled, boundCamera) {
                if (boundCamera?.cameraInfo?.hasFlashUnit() == true) {
                    boundCamera?.cameraControl?.enableTorch(torchEnabled)
                }
            }

            AndroidView(
                factory = { previewView },
                modifier = Modifier.fillMaxSize()
            )
        }
    }
}

private fun imageProxyToRotatedBitmap(image: ImageProxy): Bitmap {
    val raw = image.toBitmap()
    val rot = image.imageInfo.rotationDegrees
    val matrix = Matrix().apply { if (rot != 0) postRotate(rot.toFloat()) }
    return if (rot != 0) {
        Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, matrix, true)
    } else raw
}
