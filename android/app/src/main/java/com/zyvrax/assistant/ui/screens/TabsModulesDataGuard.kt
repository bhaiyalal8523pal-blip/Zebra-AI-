package com.zyvrax.assistant.ui.screens

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.zyvrax.assistant.BuildConfig
import com.zyvrax.assistant.model.BrainModelId
import com.zyvrax.assistant.model.HistoryStatus
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.ModuleRuntimeStatus
import com.zyvrax.assistant.modules.MediaAndBitmapStudio
import com.zyvrax.assistant.ui.theme.ZyvraColors
import com.zyvrax.assistant.viewmodel.ZyvraAgentViewModel
import com.zyvrax.assistant.viewmodel.ZyvraUiState

@Composable
fun ModulesTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        ZyvraSectionCard {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                Text("System Performance & Diagnostics", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                Button(onClick = { vm.runDiagnostics() }) {
                    Text("🧪 Run Self-Test", fontSize = 11.sp)
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                MetricBox("Brain Calls", "${state.performance.brainCalls}", Modifier.weight(1f))
                MetricBox("Avg Latency", "${state.performance.avgBrainLatencyMs} ms", Modifier.weight(1f))
                MetricBox("OK / Err", "${state.performance.completedTasks} / ${state.performance.failedTasks}", Modifier.weight(1f))
            }
            state.diagnostics?.let { diag ->
                Text("Diagnostics: ${diag.passedCount}/${diag.totalCount} Passed (${diag.ranAt})", color = ZyvraColors.MintGreen, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                diag.checks.forEach { chk ->
                    Text("${if (chk.passed) "✅" else "⚠️"} ${chk.name}: ${chk.detail}", color = ZyvraColors.TextPrimary, fontSize = 11.sp)
                }
            }
        }

        Text("18 Autonomous Multimodal Modules:", color = ZyvraColors.SoftPurple, fontSize = 12.sp, fontWeight = FontWeight.Bold)

        state.modules.forEach { mod ->
            ZyvraSectionCard {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.Top) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text("${mod.index}. ${mod.name}", color = ZyvraColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                        Text(mod.roleHi, color = ZyvraColors.SoftPurple, fontSize = 11.sp)
                        Text(
                            if (mod.lastActivity != null) "${mod.roleEn} (${mod.lastActivity})" else mod.roleEn,
                            color = ZyvraColors.TextMuted,
                            fontSize = 10.sp
                        )
                    }
                    val statusColor = when (mod.status) {
                        ModuleRuntimeStatus.ACTIVE -> ZyvraColors.SoftPurple
                        ModuleRuntimeStatus.ERROR -> ZyvraColors.NeonRose
                        ModuleRuntimeStatus.WAITING -> ZyvraColors.NeonRose
                        ModuleRuntimeStatus.READY -> ZyvraColors.MintGreen
                    }
                    Text(mod.status.name, color = statusColor, fontFamily = FontFamily.Monospace, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun MetricBox(label: String, value: String, modifier: Modifier = Modifier) {
    Column(
        modifier = modifier
            .clip(RoundedCornerShape(8.dp))
            .background(ZyvraColors.VoidBlack)
            .padding(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(value, color = ZyvraColors.TextPrimary, fontFamily = FontFamily.Monospace, fontWeight = FontWeight.Bold, fontSize = 12.sp)
        Text(label, color = ZyvraColors.TextMuted, fontSize = 10.sp)
    }
}

@Composable
fun DataMemoryTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    var showHistory by remember { mutableStateOf(false) }
    var memKey by remember { mutableStateOf("") }
    var memVal by remember { mutableStateOf("") }
    var memSearch by remember { mutableStateOf("") }
    var histFilter by remember { mutableStateOf<HistoryStatus?>(null) }
    var restoreNotice by remember { mutableStateOf("") }

    val jsonPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) {
            runCatching {
                val raw = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: ""
                val count = vm.importMemoriesJson(raw)
                restoreNotice = "Restored $count memories successfully."
            }.onFailure { err ->
                restoreNotice = err.message ?: "Restore failed"
            }
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(
                onClick = { showHistory = false },
                colors = ButtonDefaults.buttonColors(containerColor = if (!showHistory) ZyvraColors.NeonRose else ZyvraColors.CardSurface),
                modifier = Modifier.weight(1f)
            ) { Text("🧠 Memory (${state.memories.size})", fontSize = 11.sp) }
            Button(
                onClick = { showHistory = true },
                colors = ButtonDefaults.buttonColors(containerColor = if (showHistory) ZyvraColors.NeonRose else ZyvraColors.CardSurface),
                modifier = Modifier.weight(1f)
            ) { Text("📜 History (${state.history.size})", fontSize = 11.sp) }
        }

        if (!showHistory) {
            ZyvraSectionCard {
                Text("Add Persistent Memory", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                OutlinedTextField(value = memKey, onValueChange = { memKey = it }, placeholder = { Text("Topic / Key", fontSize = 11.sp) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = memVal, onValueChange = { memVal = it }, placeholder = { Text("Value", fontSize = 11.sp) }, singleLine = true, modifier = Modifier.fillMaxWidth())
                Button(
                    onClick = {
                        vm.addMemoryManual(memKey, memVal)
                        memKey = ""
                        memVal = ""
                    },
                    modifier = Modifier.fillMaxWidth()
                ) { Text("Save Memory", fontSize = 12.sp) }
            }

            OutlinedTextField(value = memSearch, onValueChange = { memSearch = it }, placeholder = { Text("Search memories...", fontSize = 11.sp) }, singleLine = true, modifier = Modifier.fillMaxWidth())

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { MediaAndBitmapStudio.shareTextFile(context, "zyvra-memories-backup.json", vm.exportMemoriesJson(), "application/json") },
                    modifier = Modifier.weight(1f)
                ) { Text("⬇ Export JSON", fontSize = 11.sp) }
                OutlinedButton(
                    onClick = { jsonPicker.launch("application/json") },
                    modifier = Modifier.weight(1f)
                ) { Text("⬆ Restore JSON", fontSize = 11.sp) }
            }
            if (restoreNotice.isNotBlank()) Text(restoreNotice, color = ZyvraColors.MintGreen, fontSize = 11.sp)

            val q = memSearch.trim().lowercase()
            state.memories.filter { q.isEmpty() || it.key.lowercase().contains(q) || it.value.lowercase().contains(q) }.forEach { mem ->
                ZyvraSectionCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(mem.key, color = ZyvraColors.SoftPurple, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                            Text(mem.value, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                        }
                        if (mem.pinned) {
                            Text("CORE", color = ZyvraColors.NeonRose, fontSize = 10.sp, fontWeight = FontWeight.Bold)
                        } else {
                            OutlinedButton(onClick = { vm.deleteMemory(mem.id) }) {
                                Text("Del", color = ZyvraColors.NeonRose, fontSize = 10.sp)
                            }
                        }
                    }
                }
            }
        } else {
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                val options: List<HistoryStatus?> = listOf(null) + HistoryStatus.entries
                options.forEach { st ->
                    val sel = histFilter == st
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .clickable { histFilter = st }
                            .padding(horizontal = 8.dp, vertical = 5.dp)
                    ) {
                        Text(st?.name ?: "ALL", color = Color.White, fontSize = 10.sp)
                    }
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { MediaAndBitmapStudio.shareTextFile(context, "zyvra-history-export.json", vm.exportHistoryJson(), "application/json") },
                    modifier = Modifier.weight(1f)
                ) { Text("⬇ Export History", fontSize = 11.sp) }
                OutlinedButton(onClick = { vm.clearHistory() }, modifier = Modifier.weight(1f)) {
                    Text("Clear", color = ZyvraColors.NeonRose, fontSize = 11.sp)
                }
            }

            state.history.filter { histFilter == null || it.status == histFilter }.forEach { entry ->
                ZyvraSectionCard {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(entry.command, color = ZyvraColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                        Text(entry.status.name, color = if (entry.status == HistoryStatus.COMPLETED) ZyvraColors.MintGreen else ZyvraColors.NeonRose, fontSize = 10.sp)
                    }
                    Text(entry.deliverableSummary ?: entry.replyHi, color = ZyvraColors.TextMuted, fontSize = 11.sp)
                    OutlinedButton(onClick = { vm.executeCommand(entry.command) }) {
                        Text("↻ Re-run", fontSize = 10.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun GuardSecurityTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    var backendDraft by remember(state.backendUrl) { mutableStateOf(state.backendUrl) }

    val requiredPerms = remember {
        buildList {
            add(Manifest.permission.RECORD_AUDIO)
            add(Manifest.permission.CAMERA)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                add(Manifest.permission.READ_MEDIA_IMAGES)
            } else {
                add(Manifest.permission.READ_EXTERNAL_STORAGE)
            }
        }
    }

    var permissionVersion by remember { mutableStateOf(0) }
    val multiPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        permissionVersion++
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // 1. Secure Backend Connection (Zero API Keys inside APK)
        ZyvraSectionCard {
            Text("Secure AI Backend & Brain Config", color = ZyvraColors.SoftPurple, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Text(
                "Zero API keys are embedded inside this APK. All Gemini & Live Voice requests proxy safely via HTTPS/WSS.",
                color = ZyvraColors.TextMuted,
                fontSize = 11.sp
            )

            OutlinedTextField(
                value = backendDraft,
                onValueChange = { backendDraft = it },
                label = { Text("ZYVRA X Server URL", fontSize = 11.sp) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(onClick = { backendDraft = BuildConfig.DEFAULT_BACKEND_URL; vm.updateBackendUrl(BuildConfig.DEFAULT_BACKEND_URL) }) {
                    Text("Cloud Dev", fontSize = 10.sp)
                }
                OutlinedButton(onClick = { backendDraft = BuildConfig.PROD_BACKEND_URL; vm.updateBackendUrl(BuildConfig.PROD_BACKEND_URL) }) {
                    Text("Cloud Prod", fontSize = 10.sp)
                }
                OutlinedButton(onClick = { backendDraft = BuildConfig.EMULATOR_BACKEND_URL; vm.updateBackendUrl(BuildConfig.EMULATOR_BACKEND_URL) }) {
                    Text("Emulator 10.0.2.2", fontSize = 10.sp)
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(onClick = { vm.updateBackendUrl(backendDraft) }, modifier = Modifier.weight(1f)) {
                    Text("Save URL", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { vm.testApiConnection() }, modifier = Modifier.weight(1f)) {
                    Text("🔌 Test AI", fontSize = 11.sp)
                }
            }
            Text(
                state.apiPingMessage,
                color = when (state.apiPingOk) {
                    true -> ZyvraColors.MintGreen
                    false -> ZyvraColors.NeonRose
                    null -> ZyvraColors.TextMuted
                },
                fontSize = 11.sp
            )

            Text("AI Brain Model:", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                BrainModelId.entries.forEach { mdl ->
                    val sel = state.brainModel == mdl
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .clickable { vm.setBrainModel(mdl) }
                            .padding(8.dp)
                    ) {
                        Text(mdl.label, color = Color.White, fontSize = 10.sp)
                    }
                }
            }

            Text("Language Mode:", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                LanguageMode.entries.forEach { lm ->
                    val sel = state.languageMode == lm
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .clickable { vm.setLanguageMode(lm) }
                            .padding(8.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(lm.label, color = Color.White, fontSize = 10.sp)
                    }
                }
            }
        }

        // 2. Android Runtime Permissions
        ZyvraSectionCard {
            Text("Android Hardware Permissions ($permissionVersion)", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            val micGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
            val camGranted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
            Text("• Microphone (RECORD_AUDIO): ${if (micGranted) "GRANTED" else "NOT GRANTED"}", color = if (micGranted) ZyvraColors.MintGreen else ZyvraColors.NeonRose, fontSize = 11.sp)
            Text("• Camera (CAMERA): ${if (camGranted) "GRANTED" else "NOT GRANTED"}", color = if (camGranted) ZyvraColors.MintGreen else ZyvraColors.NeonRose, fontSize = 11.sp)

            Button(
                onClick = { multiPermLauncher.launch(requiredPerms.toTypedArray()) },
                colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.RoyalPurple),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("Grant Mic, Camera & Media Permissions", fontSize = 11.sp)
            }
        }

        // 3. Policy Switches & Emergency Stop
        ZyvraSectionCard {
            Text("Privacy & Automation Policies", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            PolicyRow("Microphone Access", state.permissions.microphone) { v ->
                vm.setPermissionPolicy({ it.copy(microphone = v) }, "Microphone policy: $v")
            }
            PolicyRow("Camera Vision Access", state.permissions.camera) { v ->
                vm.setPermissionPolicy({ it.copy(camera = v) }, "Camera policy: $v")
            }
            PolicyRow("Screen AI / Upload", state.permissions.screenCapture) { v ->
                vm.setPermissionPolicy({ it.copy(screenCapture = v) }, "Screen policy: $v")
            }
            PolicyRow("Mobile Control (Intents)", state.permissions.mobileControl) { v ->
                vm.setPermissionPolicy({ it.copy(mobileControl = v) }, "Mobile Control policy: $v")
            }

            Button(
                onClick = { vm.emergencyStopAll() },
                colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.NeonRose),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text("🛑 EMERGENCY STOP ALL SENSORS & TASKS", fontWeight = FontWeight.Bold, fontSize = 11.sp)
            }
        }

        state.securityLogs.take(10).forEach { logItem ->
            ZyvraSectionCard(borderColor = if (logItem.level == "warn") ZyvraColors.BorderRose else ZyvraColors.BorderPurple) {
                Text(logItem.event, color = ZyvraColors.TextPrimary, fontSize = 11.sp)
                Text(logItem.timestamp, color = ZyvraColors.TextMuted, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun PolicyRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(label, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
        Switch(checked = checked, onCheckedChange = onChange)
    }
}
