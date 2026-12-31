package com.zyvrax.assistant.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.zyvrax.assistant.data.ZyvraConstants
import com.zyvrax.assistant.model.AgentState
import com.zyvrax.assistant.model.StepStatus
import com.zyvrax.assistant.model.VoicePersona
import com.zyvrax.assistant.ui.components.CameraCaptureBridge
import com.zyvrax.assistant.ui.components.LiveCameraPreview
import com.zyvrax.assistant.ui.theme.ZyvraColors
import com.zyvrax.assistant.viewmodel.ZyvraAgentViewModel
import com.zyvrax.assistant.viewmodel.ZyvraUiState
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sin

@Composable
fun LiveVoiceTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.toggleDictation()
    }
    var showLogs by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Voice Hero Card + Waveform + Live Transcript
        ZyvraSectionCard {
            val activeLevel = when {
                state.voiceLevel > 0.02f -> state.voiceLevel
                state.agentState == AgentState.SPEAKING || state.agentState == AgentState.LISTENING -> 0.55f
                else -> 0.1f
            }

            Row(
                modifier = Modifier.fillMaxWidth().height(32.dp),
                horizontalArrangement = Arrangement.Center,
                verticalAlignment = Alignment.CenterVertically
            ) {
                for (i in 0 until 14) {
                    val factor = abs(sin((i + 1) * 0.75f + activeLevel * 6f))
                    val barHeight = (6 + activeLevel * 22f * (0.4f + 0.6f * factor)).dp
                    Box(
                        modifier = Modifier
                            .padding(horizontal = 2.dp)
                            .width(4.dp)
                            .height(barHeight)
                            .clip(RoundedCornerShape(4.dp))
                            .background(
                                Brush.verticalGradient(
                                    listOf(ZyvraColors.SoftPurple, ZyvraColors.ElectricBlue)
                                )
                            )
                    )
                }
            }

            Text(
                text = state.agentState.displayTitleHi,
                color = ZyvraColors.TextPrimary,
                fontWeight = FontWeight.Bold,
                fontSize = 14.sp
            )
            Text(
                text = "${ZyvraConstants.CREATOR_NAME} (${ZyvraConstants.CREATOR_LOCATION}) · ${state.languageMode.label}",
                color = ZyvraColors.SoftPurple,
                fontSize = 11.sp
            )

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        val granted = ContextCompat.checkSelfPermission(
                            context,
                            Manifest.permission.RECORD_AUDIO
                        ) == PackageManager.PERMISSION_GRANTED
                        if (granted) vm.toggleDictation() else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.NeonRose),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (state.dictating) "⏹ Stop Mic" else "🎤 बोलें / Speak", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
                OutlinedButton(
                    onClick = { vm.toggleLiveVoiceSession() },
                    border = BorderStroke(1.dp, ZyvraColors.RoyalPurple),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        if (state.liveVoiceActive) "⏹ End Live" else "🎙️ Live Voice",
                        color = ZyvraColors.SoftPurple,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }

            // Live Transcription Box
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(10.dp))
                    .background(ZyvraColors.VoidBlack)
                    .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(10.dp))
                    .padding(10.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                val badgeText = when {
                    state.agentState == AgentState.SPEAKING -> "🔊 SPEAKING (TTS)"
                    state.liveVoiceActive -> "● MIC LIVE VOICE"
                    state.dictating -> "● MIC LISTENING"
                    state.wakeWordActive -> "● WAKE WORD STANDBY"
                    else -> "MIC OFF · READY"
                }
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text("Live Transcription", color = ZyvraColors.SoftPurple, fontSize = 10.sp)
                    Text(badgeText, color = ZyvraColors.NeonRose, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
                val lt = state.liveTranscript
                val displayTranscript = buildString {
                    if (lt.userText.isNotBlank()) append("You: ${lt.userText}")
                    if (lt.assistantText.isNotBlank()) {
                        if (isNotEmpty()) append("\n")
                        append("ZYVRA X: ${lt.assistantText}")
                    }
                    if (isEmpty()) append("माइक्रोफोन दबाकर बोलें — लाइव टेक्स्ट यहाँ दिखेगा।")
                }
                Text(displayTranscript, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
            }

            // Starter Voice Chips
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ZyvraConstants.VOICE_STARTERS.forEach { starter ->
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(ZyvraColors.VoidBlack)
                            .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(8.dp))
                            .clickable { vm.executeCommand(starter) }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Text(starter, color = ZyvraColors.TextPrimary, fontSize = 11.sp)
                    }
                }
            }
        }

        // 2. Execution Controls (Pause / Resume / Stop / Retry)
        ZyvraSectionCard {
            Text("Execution Controls", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            val busy = state.agentState in setOf(AgentState.THINKING, AgentState.PLANNING, AgentState.EXECUTING)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { vm.pauseTask() }, enabled = busy, modifier = Modifier.weight(1f)) {
                    Text("⏸", fontSize = 12.sp)
                }
                OutlinedButton(onClick = { vm.resumeTask() }, enabled = state.agentState == AgentState.PAUSED, modifier = Modifier.weight(1f)) {
                    Text("▶", fontSize = 12.sp)
                }
                OutlinedButton(onClick = { vm.emergencyStopAll() }, modifier = Modifier.weight(1f)) {
                    Text("⏹", fontSize = 12.sp, color = ZyvraColors.NeonRose)
                }
                OutlinedButton(onClick = { vm.retryLastCommand() }, enabled = !busy && state.lastCommand.isNotBlank(), modifier = Modifier.weight(1f)) {
                    Text("↻", fontSize = 12.sp)
                }
            }
        }

        // 3. Voice Studio Settings
        ZyvraSectionCard {
            Text("Voice Studio · Persona, Speed & Wake Word", color = ZyvraColors.SoftPurple, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                VoicePersona.entries.forEach { persona ->
                    val selected = state.voiceSettings.voiceName == persona.voiceName
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (selected) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .border(1.dp, if (selected) ZyvraColors.NeonRose else ZyvraColors.BorderPurple, RoundedCornerShape(8.dp))
                            .clickable {
                                vm.updateVoiceSettings { it.copy(voiceName = persona.voiceName, gender = persona.gender) }
                            }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Text(persona.label, color = Color.White, fontSize = 11.sp)
                    }
                }
            }

            Text("Speed: ${"%.1f".format(state.voiceSettings.speed)}x", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(
                value = state.voiceSettings.speed,
                onValueChange = { v -> vm.updateVoiceSettings { it.copy(speed = v) } },
                valueRange = 0.6f..1.5f,
                colors = SliderDefaults.colors(thumbColor = ZyvraColors.NeonRose, activeTrackColor = ZyvraColors.RoyalPurple)
            )
            Text("Pitch: ${"%.2f".format(state.voiceSettings.pitch)}", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(
                value = state.voiceSettings.pitch,
                onValueChange = { v -> vm.updateVoiceSettings { it.copy(pitch = v) } },
                valueRange = 0.7f..1.3f,
                colors = SliderDefaults.colors(thumbColor = ZyvraColors.NeonRose, activeTrackColor = ZyvraColors.RoyalPurple)
            )

            OutlinedButton(
                onClick = { vm.toggleWakeWord() },
                border = BorderStroke(1.dp, ZyvraColors.NeonRose),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    if (state.wakeWordActive) "🎙️ Wake Word Active (Tap to Stop)" else "🎙️ Enable Wake Word (\"Hey ZYVRA\")",
                    color = Color.White,
                    fontSize = 12.sp
                )
            }
        }

        // 4. Task Plan Card
        state.currentPlan?.let { plan ->
            ZyvraSectionCard {
                Text("Task Plan · ${plan.planTitle}", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                plan.steps.forEach { step ->
                    Row(
                        modifier = Modifier.fillMaxWidth().padding(vertical = 3.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(step.titleHi, color = ZyvraColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                            Text("${step.moduleName} · ${step.titleEn}", color = ZyvraColors.TextMuted, fontSize = 10.sp)
                        }
                        Text(
                            text = step.status.name,
                            color = if (step.status == StepStatus.COMPLETED) ZyvraColors.MintGreen else ZyvraColors.SoftPurple,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // 5. Conversation / Logs Feed
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedButton(onClick = { showLogs = false }, modifier = Modifier.weight(1f)) {
                Text("Conversation (${state.messages.size})", fontSize = 11.sp, color = if (!showLogs) ZyvraColors.NeonRose else ZyvraColors.TextMuted)
            }
            OutlinedButton(onClick = { showLogs = true }, modifier = Modifier.weight(1f)) {
                Text("Logs (${state.executionLogs.size})", fontSize = 11.sp, color = if (showLogs) ZyvraColors.NeonRose else ZyvraColors.TextMuted)
            }
        }

        if (!showLogs) {
            state.messages.reversed().take(15).forEach { msg ->
                ZyvraSectionCard(
                    borderColor = if (msg.role == "user") ZyvraColors.BorderRose else ZyvraColors.BorderPurple
                ) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(
                            if (msg.role == "user") ZyvraConstants.CREATOR_NAME else "ZYVRA X",
                            color = ZyvraColors.SoftPurple,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(msg.timestamp, color = ZyvraColors.TextMuted, fontSize = 10.sp)
                    }
                    Text(msg.textHi, color = ZyvraColors.TextPrimary, fontSize = 13.sp)
                    if (!msg.textEn.isNullOrBlank() && msg.textEn != msg.textHi) {
                        Text(msg.textEn, color = ZyvraColors.TextMuted, fontSize = 11.sp)
                    }
                }
            }
        } else {
            state.executionLogs.take(25).forEach { entry ->
                ZyvraSectionCard {
                    Text("[${entry.moduleName}] ${entry.message}", color = ZyvraColors.TextPrimary, fontSize = 11.sp)
                    Text(entry.timestamp, color = ZyvraColors.TextMuted, fontSize = 10.sp)
                }
            }
        }
    }
}

@Composable
fun VisionScreenTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    val cameraBridge = remember { CameraCaptureBridge() }
    var camQuestion by remember { mutableStateOf("") }
    var scrQuestion by remember { mutableStateOf("") }

    val cameraPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.toggleCamera()
    }

    val screenPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.GetContent()
    ) { uri ->
        if (uri != null) vm.loadScreenBitmapFromUri(uri)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // SECTION A: CameraX Live Vision (Module 12)
        ZyvraSectionCard {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text("Live Camera & Continuous Vision", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Text(
                    if (state.cameraActive) "● CAMERAX LIVE" else "CAMERA OFF",
                    color = if (state.cameraActive) ZyvraColors.NeonRose else ZyvraColors.TextMuted,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            LiveCameraPreview(
                active = state.cameraActive,
                useRearCamera = state.cameraRear,
                zoomLevel = state.cameraZoom,
                torchEnabled = state.cameraTorch,
                bridge = cameraBridge,
                modifier = Modifier.fillMaxWidth().height(210.dp)
            )

            Text(
                "✅ पहचान सकता है: फ्रेम में दिखने वाली वस्तुएं, टेक्स्ट (OCR), रंग। ❌ सीमाएं: फ्रेम के बाहर या बंद बॉक्स के अंदर नहीं देख सकता।",
                color = ZyvraColors.TextMuted,
                fontSize = 11.sp
            )

            if (state.cameraError.isNotBlank()) {
                Text(state.cameraError, color = ZyvraColors.NeonRose, fontSize = 11.sp)
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Button(
                    onClick = {
                        val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
                            PackageManager.PERMISSION_GRANTED
                        if (granted || state.cameraActive) vm.toggleCamera() else cameraPermLauncher.launch(Manifest.permission.CAMERA)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.cameraActive) ZyvraColors.NeonRose else ZyvraColors.RoyalPurple
                    ),
                    modifier = Modifier.weight(1.2f)
                ) {
                    Text(if (state.cameraActive) "⏹ Stop Cam" else "📷 Start Cam", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { vm.switchCameraLens() }, modifier = Modifier.weight(1f)) {
                    Text(if (state.cameraRear) "Rear" else "Front", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { vm.toggleCameraTorch() }, enabled = state.cameraActive, modifier = Modifier.weight(1f)) {
                    Text(if (state.cameraTorch) "⚡ ON" else "⚡ Flash", fontSize = 11.sp)
                }
            }

            Text("Zoom: ${"%.1f".format(state.cameraZoom)}x", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(
                value = state.cameraZoom,
                onValueChange = { vm.setCameraZoom(it) },
                valueRange = 1f..3f
            )

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = camQuestion,
                    onValueChange = { camQuestion = it },
                    placeholder = { Text("Ask about visible frame...", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        cameraBridge.triggerCapture(
                            onBitmap = { bmp -> vm.analyzeCameraBitmap(bmp, camQuestion, "camera_single") },
                            onError = { /* handled in VM */ }
                        )
                    },
                    enabled = state.cameraActive && !state.cameraAnalyzing
                ) {
                    Text(if (state.cameraAnalyzing) "..." else "Analyze", fontSize = 11.sp)
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("🛰️ Continuous Vision (4.5s)", color = ZyvraColors.SoftPurple, fontSize = 12.sp)
                Switch(
                    checked = state.cameraContinuous,
                    onCheckedChange = { enabled ->
                        vm.setContinuousVision(enabled) {
                            cameraBridge.triggerCapture(
                                onBitmap = { bmp ->
                                    vm.analyzeCameraBitmap(
                                        bmp,
                                        "Continuous check: objects, text, or scene changes in frame?",
                                        "camera_continuous"
                                    )
                                },
                                onError = {}
                            )
                        }
                    },
                    enabled = state.cameraActive
                )
            }

            state.visionHistory.take(4).forEach { res ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(ZyvraColors.VoidBlack)
                        .padding(8.dp)
                ) {
                    Text("${res.source.uppercase()} · ${res.sceneChange}", color = ZyvraColors.NeonRose, fontSize = 10.sp)
                    Text(res.descriptionHi.ifBlank { res.descriptionEn }, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                    Text("Objects: ${res.detectedObjects.joinToString().ifBlank { "None" }} | OCR: ${res.detectedText.ifBlank { "None" }}", color = ZyvraColors.TextMuted, fontSize = 10.sp)
                }
            }
        }

        // SECTION B: Screen AI Screenshot Upload & Guidance (Module 13)
        ZyvraSectionCard {
            Text("Screen AI (Screenshot Assistant)", color = ZyvraColors.SoftPurple, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            state.uploadedScreenBitmap?.let { bmp ->
                Image(
                    bitmap = bmp.asImageBitmap(),
                    contentDescription = "Uploaded screenshot",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxWidth().height(170.dp).clip(RoundedCornerShape(10.dp))
                )
            }
            if (state.screenError.isNotBlank()) {
                Text(state.screenError, color = ZyvraColors.NeonRose, fontSize = 11.sp)
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = { screenPicker.launch("image/*") },
                    colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.RoyalPurple),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("📷 Upload Screenshot", fontSize = 11.sp)
                }
                if (state.uploadedScreenBitmap != null) {
                    OutlinedButton(onClick = { vm.clearScreenBitmap() }) {
                        Text("Clear", fontSize = 11.sp)
                    }
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = scrQuestion,
                    onValueChange = { scrQuestion = it },
                    placeholder = { Text("Ask about buttons/settings...", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = { vm.analyzeUploadedScreen(scrQuestion) },
                    enabled = state.uploadedScreenBitmap != null && !state.screenAnalyzing
                ) {
                    Text(if (state.screenAnalyzing) "..." else "Read", fontSize = 11.sp)
                }
            }
            state.screenHistory.take(3).forEach { scr ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(ZyvraColors.VoidBlack)
                        .padding(8.dp)
                ) {
                    Text(scr.descriptionHi.ifBlank { scr.descriptionEn }, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                    Text("Next Tip: ${scr.nextActionTip}", color = ZyvraColors.SoftPurple, fontSize = 11.sp)
                    Text("UI: ${scr.uiElements.joinToString()}", color = ZyvraColors.TextMuted, fontSize = 10.sp)
                }
            }
        }
    }
}

@Composable
fun ZyvraSectionCard(
    borderColor: Color = ZyvraColors.BorderPurple,
    content: @Composable () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = ZyvraColors.CardSurface),
        border = BorderStroke(1.dp, borderColor),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            content()
        }
    }
}
