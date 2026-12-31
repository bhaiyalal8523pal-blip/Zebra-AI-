package com.zyvrax.assistant

import android.Manifest
import android.content.pm.PackageManager
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.viewmodel.compose.viewModel
import com.zyvrax.assistant.data.ZyvraConstants
import com.zyvrax.assistant.model.AgentState
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.WorkspaceTab
import com.zyvrax.assistant.ui.components.FemaleAvatarCanvas
import com.zyvrax.assistant.ui.screens.DataMemoryTab
import com.zyvrax.assistant.ui.screens.DeliverableBuildTab
import com.zyvrax.assistant.ui.screens.GuardSecurityTab
import com.zyvrax.assistant.ui.screens.LiveVoiceTab
import com.zyvrax.assistant.ui.screens.MediaStudioTab
import com.zyvrax.assistant.ui.screens.ModulesTab
import com.zyvrax.assistant.ui.screens.VisionScreenTab
import com.zyvrax.assistant.ui.theme.ZyvraColors
import com.zyvrax.assistant.ui.theme.ZyvraXTheme
import com.zyvrax.assistant.viewmodel.ZyvraAgentViewModel
import com.zyvrax.assistant.viewmodel.ZyvraUiState

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            ZyvraXTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = ZyvraColors.VoidBlack
                ) {
                    val vm: ZyvraAgentViewModel = viewModel()
                    ZyvraXMainScreen(vm = vm)
                }
            }
        }
    }
}

@Composable
fun ZyvraXMainScreen(vm: ZyvraAgentViewModel) {
    val state by vm.uiState.collectAsState()
    val context = LocalContext.current
    var commandText by remember { mutableStateOf("") }
    var showAvatarStage by remember { mutableStateOf(true) }

    val micPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.toggleDictation()
    }

    val liveMicPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        if (granted) vm.toggleLiveVoiceSession()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        ZyvraColors.VoidBlack,
                        Color(0xFF070B1E),
                        ZyvraColors.VoidBlack
                    )
                )
            )
            .windowInsetsPadding(WindowInsets.safeDrawing)
            .imePadding()
    ) {
        // 1. Top Identity & Telemetry Bar
        ZyvraHeaderBar(
            state = state,
            showAvatarStage = showAvatarStage,
            onToggleAvatar = { showAvatarStage = !showAvatarStage },
            onToggleTts = { vm.setTtsEnabled(!state.ttsEnabled) },
            onEmergencyStop = { vm.emergencyStopAll() }
        )

        // 2. Holographic Female Assistant Avatar Stage + Live Progress
        AnimatedVisibility(visible = showAvatarStage) {
            ZyvraAvatarStage(state = state)
        }

        // 3. Completion / Friendly Hindi Error Banners
        state.completionBanner?.let { banner ->
            BannerCard(
                title = "✅ ${banner.titleHi} (${banner.titleEn})",
                detail = banner.detail,
                borderColor = ZyvraColors.MintGreen,
                actionLabel = if (banner.deliverableTab != null) "View Result" else null,
                onAction = {
                    banner.deliverableTab?.let { vm.selectTab(it) }
                    vm.dismissBanners()
                },
                onDismiss = { vm.dismissBanners() }
            )
        }

        state.errorBanner?.let { err ->
            BannerCard(
                title = "⚠️ ${err.titleHi}",
                detail = "${err.titleEn}\n💡 ${err.suggestion}",
                borderColor = ZyvraColors.NeonRose,
                actionLabel = if (err.canRetry) "↻ Retry" else null,
                onAction = { vm.retryLastCommand() },
                onDismiss = { vm.dismissBanners() }
            )
        }

        // 4. Scrollable 7 Workspace Tabs
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(ZyvraColors.DeepSurface)
                .border(1.dp, ZyvraColors.BorderPurple)
                .horizontalScroll(rememberScrollState())
                .padding(horizontal = 8.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            WorkspaceTab.entries.forEach { tab ->
                val selected = state.activeTab == tab
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(10.dp))
                        .background(
                            if (selected) {
                                Brush.horizontalGradient(
                                    listOf(ZyvraColors.NeonRose, ZyvraColors.RoyalPurple)
                                )
                            } else {
                                Brush.horizontalGradient(
                                    listOf(ZyvraColors.CardSurface, ZyvraColors.CardSurface)
                                )
                            }
                        )
                        .border(
                            1.dp,
                            if (selected) Color.Transparent else ZyvraColors.BorderPurple,
                            RoundedCornerShape(10.dp)
                        )
                        .clickable { vm.selectTab(tab) }
                        .padding(horizontal = 12.dp, vertical = 7.dp)
                ) {
                    Text(
                        text = tab.label,
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium
                    )
                }
            }
        }

        // 5. Active Workspace Tab Body
        Box(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
        ) {
            when (state.activeTab) {
                WorkspaceTab.LIVE -> LiveVoiceTab(state = state, vm = vm)
                WorkspaceTab.VISION -> VisionScreenTab(state = state, vm = vm)
                WorkspaceTab.STUDIO -> MediaStudioTab(state = state, vm = vm)
                WorkspaceTab.DELIVERABLE -> DeliverableBuildTab(state = state, vm = vm)
                WorkspaceTab.MODULES -> ModulesTab(state = state, vm = vm)
                WorkspaceTab.DATA -> DataMemoryTab(state = state, vm = vm)
                WorkspaceTab.GUARD -> GuardSecurityTab(state = state, vm = vm)
            }
        }

        // 6. Voice-First Command Dock
        ZyvraCommandDock(
            state = state,
            commandText = commandText,
            onCommandChange = { commandText = it },
            onExecute = { cmd ->
                vm.executeCommand(cmd)
                if (cmd == commandText) commandText = ""
            },
            onSelectLanguage = { vm.setLanguageMode(it) },
            onDictateClick = {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED
                if (granted) vm.toggleDictation() else micPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
            },
            onLiveVoiceClick = {
                val granted = ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.RECORD_AUDIO
                ) == PackageManager.PERMISSION_GRANTED
                if (granted || state.liveVoiceActive) {
                    vm.toggleLiveVoiceSession()
                } else {
                    liveMicPermLauncher.launch(Manifest.permission.RECORD_AUDIO)
                }
            },
            onPause = { vm.pauseTask() },
            onResume = { vm.resumeTask() },
            onStopAll = { vm.emergencyStopAll() }
        )
    }

    // 7. Security Permission Confirmation Gate Dialog
    state.pendingPermission?.let { req ->
        AlertDialog(
            onDismissRequest = { vm.resolvePendingPermission(false) },
            containerColor = ZyvraColors.CardSurface,
            titleContentColor = ZyvraColors.NeonRose,
            textContentColor = ZyvraColors.TextPrimary,
            title = {
                Text(
                    text = "🔒 Security Guard Confirmation (${req.assessment.level.uppercase()})",
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = req.assessment.actionLabel,
                        color = ZyvraColors.SoftPurple,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                    Text(req.assessment.reasonHi, fontSize = 12.sp)
                    Text(req.assessment.reasonEn, color = ZyvraColors.TextMuted, fontSize = 11.sp)
                    Text(
                        text = "Command: \"${req.command}\"",
                        color = ZyvraColors.SoftPurple,
                        fontSize = 11.sp
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = { vm.resolvePendingPermission(true) },
                    colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.MintGreen)
                ) {
                    Text("Approve (अनुमति दें)", color = Color.Black, fontWeight = FontWeight.Bold, fontSize = 11.sp)
                }
            },
            dismissButton = {
                OutlinedButton(
                    onClick = { vm.resolvePendingPermission(false) },
                    border = BorderStroke(1.dp, ZyvraColors.NeonRose)
                ) {
                    Text("Deny (रोकें)", color = ZyvraColors.NeonRose, fontSize = 11.sp)
                }
            }
        )
    }
}

@Composable
private fun ZyvraHeaderBar(
    state: ZyvraUiState,
    showAvatarStage: Boolean,
    onToggleAvatar: () -> Unit,
    onToggleTts: () -> Unit,
    onEmergencyStop: () -> Unit
) {
    val activeSensors = state.dictating || state.liveVoiceActive || state.cameraActive
    val busy = state.agentState != AgentState.IDLE

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(ZyvraColors.DeepSurface)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Box(
                    modifier = Modifier
                        .size(10.dp)
                        .clip(CircleShape)
                        .background(if (state.apiPingOk == true) ZyvraColors.MintGreen else ZyvraColors.NeonRose)
                )
                Text(
                    text = ZyvraConstants.ASSISTANT_NAME,
                    color = Color.White,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(6.dp))
                        .background(ZyvraColors.CardSurface)
                        .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(6.dp))
                        .padding(horizontal = 6.dp, vertical = 2.dp)
                ) {
                    Text(
                        text = state.agentState.badgeLabel,
                        color = ZyvraColors.SoftPurple,
                        fontSize = 9.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
            Text(
                text = "${ZyvraConstants.CREATOR_NAME} · ${ZyvraConstants.CREATOR_LOCATION}",
                color = ZyvraColors.TextMuted,
                fontSize = 10.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (activeSensors) {
                val sensorText = buildList {
                    if (state.dictating || state.liveVoiceActive) add("● MIC")
                    if (state.cameraActive) add("● CAM")
                }.joinToString(" · ")
                Text(sensorText, color = ZyvraColors.NeonRose, fontSize = 9.sp, fontWeight = FontWeight.Bold)
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
            if (busy || activeSensors) {
                OutlinedButton(
                    onClick = onEmergencyStop,
                    border = BorderStroke(1.dp, ZyvraColors.NeonRose),
                    modifier = Modifier.height(32.dp)
                ) {
                    Text("⏹", color = ZyvraColors.NeonRose, fontSize = 11.sp)
                }
            }
            OutlinedButton(onClick = onToggleTts, modifier = Modifier.height(32.dp)) {
                Text(if (state.ttsEnabled) "🔊" else "🔇", fontSize = 11.sp)
            }
            OutlinedButton(onClick = onToggleAvatar, modifier = Modifier.height(32.dp)) {
                Text(if (showAvatarStage) "Hide" else "Avatar", fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun ZyvraAvatarStage(state: ZyvraUiState) {
    Card(
        colors = CardDefaults.cardColors(containerColor = Color(0xFF060A1D)),
        border = BorderStroke(1.dp, ZyvraColors.BorderPurple),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 6.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(width = 118.dp, height = 134.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(
                        Brush.radialGradient(
                            colors = listOf(Color(0xFF151E48), Color(0xFF050816))
                        )
                    )
            ) {
                FemaleAvatarCanvas(
                    agentState = state.agentState,
                    voiceLevel = state.voiceLevel
                )
            }

            Column(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = state.agentState.displayTitleHi,
                    color = ZyvraColors.TextPrimary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = ZyvraConstants.TAGLINE,
                    color = ZyvraColors.SoftPurple,
                    fontSize = 9.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = state.progress.statusHi,
                    color = ZyvraColors.TextMuted,
                    fontSize = 11.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (state.progress.active || state.progress.percent > 0) {
                    LinearProgressIndicator(
                        progress = { (state.progress.percent / 100f).coerceIn(0f, 1f) },
                        color = ZyvraColors.NeonRose,
                        trackColor = ZyvraColors.CardSurface,
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(6.dp)
                            .clip(RoundedCornerShape(4.dp))
                    )
                }
            }
        }
    }
}

@Composable
private fun BannerCard(
    title: String,
    detail: String,
    borderColor: Color,
    actionLabel: String?,
    onAction: () -> Unit,
    onDismiss: () -> Unit
) {
    Card(
        colors = CardDefaults.cardColors(containerColor = ZyvraColors.CardSurface),
        border = BorderStroke(1.dp, borderColor),
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 10.dp, vertical = 4.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(title, color = Color.White, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                Text(
                    detail,
                    color = ZyvraColors.TextMuted,
                    fontSize = 10.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (actionLabel != null) {
                TextButton(onClick = onAction) {
                    Text(actionLabel, color = ZyvraColors.SoftPurple, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
            TextButton(onClick = onDismiss) {
                Text("✕", color = ZyvraColors.TextMuted, fontSize = 12.sp)
            }
        }
    }
}

@Composable
private fun ZyvraCommandDock(
    state: ZyvraUiState,
    commandText: String,
    onCommandChange: (String) -> Unit,
    onExecute: (String) -> Unit,
    onSelectLanguage: (LanguageMode) -> Unit,
    onDictateClick: () -> Unit,
    onLiveVoiceClick: () -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onStopAll: () -> Unit
) {
    val busy = state.agentState in setOf(AgentState.THINKING, AgentState.PLANNING, AgentState.EXECUTING)

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(ZyvraColors.DeepSurface)
            .border(1.dp, ZyvraColors.BorderPurple)
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        // Preset Chips + Language Switcher
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            LanguageMode.entries.forEach { lm ->
                val sel = state.languageMode == lm
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(7.dp))
                        .background(if (sel) ZyvraColors.ElectricBlue else ZyvraColors.VoidBlack)
                        .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(7.dp))
                        .clickable { onSelectLanguage(lm) }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(lm.label, color = Color.White, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }
            Spacer(modifier = Modifier.width(4.dp))
            ZyvraConstants.QUICK_COMMAND_PRESETS.forEach { (label, fullCmd) ->
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(7.dp))
                        .background(ZyvraColors.CardSurface)
                        .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(7.dp))
                        .clickable { onExecute(fullCmd) }
                        .padding(horizontal = 8.dp, vertical = 4.dp)
                ) {
                    Text(label, color = ZyvraColors.SoftPurple, fontSize = 10.sp)
                }
            }
        }

        // Input + Voice + Execute Row
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            OutlinedTextField(
                value = commandText,
                onValueChange = onCommandChange,
                placeholder = {
                    Text("हिंदी, Hinglish या English में बोलें/लिखें...", fontSize = 11.sp, color = ZyvraColors.TextMuted)
                },
                singleLine = true,
                keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                keyboardActions = KeyboardActions(onSend = {
                    if (commandText.isNotBlank()) onExecute(commandText)
                }),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = ZyvraColors.RoyalPurple,
                    unfocusedBorderColor = ZyvraColors.BorderPurple,
                    focusedTextColor = ZyvraColors.TextPrimary,
                    unfocusedTextColor = ZyvraColors.TextPrimary
                ),
                modifier = Modifier.weight(1f)
            )

            Button(
                onClick = onDictateClick,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.dictating) ZyvraColors.NeonRose else ZyvraColors.CardSurface
                )
            ) {
                Text(if (state.dictating) "⏹" else "🎤", fontSize = 13.sp)
            }

            Button(
                onClick = onLiveVoiceClick,
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (state.liveVoiceActive) ZyvraColors.NeonRose else ZyvraColors.RoyalPurple
                )
            ) {
                Text(if (state.liveVoiceActive) "End" else "Live", fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }

            Button(
                onClick = { if (commandText.isNotBlank()) onExecute(commandText) },
                enabled = commandText.isNotBlank(),
                colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.NeonRose)
            ) {
                Text("Go", fontSize = 11.sp, fontWeight = FontWeight.Bold)
            }
        }

        if (busy || state.agentState == AgentState.PAUSED) {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (busy) {
                    OutlinedButton(onClick = onPause, modifier = Modifier.weight(1f)) {
                        Text("⏸ Pause", fontSize = 11.sp)
                    }
                } else {
                    OutlinedButton(onClick = onResume, modifier = Modifier.weight(1f)) {
                        Text("▶ Resume", fontSize = 11.sp)
                    }
                }
                OutlinedButton(
                    onClick = onStopAll,
                    border = BorderStroke(1.dp, ZyvraColors.NeonRose),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("⏹ Stop All", color = ZyvraColors.NeonRose, fontSize = 11.sp)
                }
            }
        }
    }
}
