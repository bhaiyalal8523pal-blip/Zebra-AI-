package com.zyvrax.assistant.viewmodel

import android.app.Application
import android.graphics.Bitmap
import android.net.Uri
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.zyvrax.assistant.data.ZyvraConstants
import com.zyvrax.assistant.data.ZyvraLocalStore
import com.zyvrax.assistant.data.ZyvraRepository
import com.zyvrax.assistant.model.AgentState
import com.zyvrax.assistant.model.BrainModelId
import com.zyvrax.assistant.model.ConversationMessage
import com.zyvrax.assistant.model.Deliverable
import com.zyvrax.assistant.model.DiagnosticCheckResult
import com.zyvrax.assistant.model.DiagnosticReport
import com.zyvrax.assistant.model.ExecutionLogEntry
import com.zyvrax.assistant.model.FriendlyErrorBanner
import com.zyvrax.assistant.model.HistoryEntry
import com.zyvrax.assistant.model.HistoryStatus
import com.zyvrax.assistant.model.IntentType
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.LiveProgressState
import com.zyvrax.assistant.model.LiveTranscriptState
import com.zyvrax.assistant.model.MediaEditParams
import com.zyvrax.assistant.model.MediaStudioAsset
import com.zyvrax.assistant.model.MemoryItem
import com.zyvrax.assistant.model.ModuleRuntimeStatus
import com.zyvrax.assistant.model.PendingPermissionRequest
import com.zyvrax.assistant.model.PerformanceStats
import com.zyvrax.assistant.model.PermissionPolicyState
import com.zyvrax.assistant.model.ScreenAnalysisResult
import com.zyvrax.assistant.model.SecurityLogEntry
import com.zyvrax.assistant.model.StepStatus
import com.zyvrax.assistant.model.TaskCompletionBanner
import com.zyvrax.assistant.model.TaskPlan
import com.zyvrax.assistant.model.VisionAnalysisResult
import com.zyvrax.assistant.model.VoiceSettings
import com.zyvrax.assistant.model.WebsiteTemplateId
import com.zyvrax.assistant.model.WorkspaceTab
import com.zyvrax.assistant.model.ZyvraModuleId
import com.zyvrax.assistant.model.ZyvraModuleInfo
import com.zyvrax.assistant.modules.MediaAndBitmapStudio
import com.zyvrax.assistant.modules.MobileControlEngine
import com.zyvrax.assistant.modules.SecurityClassifier
import com.zyvrax.assistant.modules.VoiceAndAudioEngine
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalTime
import java.time.format.DateTimeFormatter

data class ZyvraUiState(
    val agentState: AgentState = AgentState.IDLE,
    val voiceLevel: Float = 0f,
    val liveVoiceActive: Boolean = false,
    val dictating: Boolean = false,
    val wakeWordActive: Boolean = false,
    val ttsEnabled: Boolean = true,
    val voiceSettings: VoiceSettings = VoiceSettings(),
    val languageMode: LanguageMode = LanguageMode.BILINGUAL,
    val brainModel: BrainModelId = BrainModelId.GEMINI_4_HYDROGEN,
    val backendUrl: String = "",
    val apiKeyConfigured: Boolean? = null,
    val apiPingMessage: String = "Tap Test Connection to verify backend",
    val apiPingOk: Boolean? = null,
    val modules: List<ZyvraModuleInfo> = ZyvraConstants.INITIAL_CORE_MODULES,
    val progress: LiveProgressState = LiveProgressState(),
    val currentPlan: TaskPlan? = null,
    val latestDeliverable: Deliverable? = null,
    val messages: List<ConversationMessage> = emptyList(),
    val executionLogs: List<ExecutionLogEntry> = emptyList(),
    val memories: List<MemoryItem> = emptyList(),
    val history: List<HistoryEntry> = emptyList(),
    val permissions: PermissionPolicyState = PermissionPolicyState(),
    val securityLogs: List<SecurityLogEntry> = emptyList(),
    val pendingPermission: PendingPermissionRequest? = null,
    val liveTranscript: LiveTranscriptState = LiveTranscriptState(),
    val performance: PerformanceStats = PerformanceStats(),
    val diagnostics: DiagnosticReport? = null,
    val activeTab: WorkspaceTab = WorkspaceTab.LIVE,
    val lastCommand: String = "",
    val completionBanner: TaskCompletionBanner? = null,
    val errorBanner: FriendlyErrorBanner? = null,
    // Vision & Screen AI
    val cameraActive: Boolean = false,
    val cameraRear: Boolean = true,
    val cameraZoom: Float = 1f,
    val cameraTorch: Boolean = false,
    val cameraContinuous: Boolean = false,
    val cameraAnalyzing: Boolean = false,
    val cameraError: String = "",
    val visionHistory: List<VisionAnalysisResult> = emptyList(),
    val uploadedScreenBitmap: Bitmap? = null,
    val screenAnalyzing: Boolean = false,
    val screenError: String = "",
    val screenHistory: List<ScreenAnalysisResult> = emptyList(),
    // Media Studio
    val studioGenerating: Boolean = false,
    val studioError: String = "",
    val studioSourceBitmap: Bitmap? = null,
    val studioEditedBitmap: Bitmap? = null,
    val studioSvgCode: String? = null,
    val studioTitle: String = "ZYVRA X Studio Canvas",
    val studioEditParams: MediaEditParams = MediaEditParams(),
    val studioAssets: List<MediaStudioAsset> = emptyList()
)

class ZyvraAgentViewModel(application: Application) : AndroidViewModel(application) {
    private val localStore = ZyvraLocalStore(application)
    private val repository = ZyvraRepository(localStore)
    private val mobileControl = MobileControlEngine(application)
    val voiceEngine = VoiceAndAudioEngine(application, repository, viewModelScope)

    private val _uiState = MutableStateFlow(
        ZyvraUiState(
            voiceSettings = localStore.loadVoiceSettings(),
            languageMode = localStore.loadVoiceSettings().languageMode,
            brainModel = localStore.loadBrainModel(),
            backendUrl = localStore.getBackendUrl(),
            memories = localStore.loadMemories(),
            history = localStore.loadHistory(),
            permissions = localStore.loadPolicies(),
            messages = listOf(
                ConversationMessage(
                    id = "welcome-1",
                    role = "assistant",
                    textHi = ZyvraConstants.GREETING_HI,
                    textEn = ZyvraConstants.GREETING_EN,
                    timestamp = nowTime(),
                    moduleTag = "ZYVRA X · Android"
                )
            )
        )
    )
    val uiState: StateFlow<ZyvraUiState> = _uiState.asStateFlow()

    private var activeTaskJob: Job? = null
    private var continuousVisionJob: Job? = null
    private var pausedGate: CompletableDeferred<Unit>? = null
    private var permissionGate: CompletableDeferred<Boolean>? = null
    private var embeddedWebsiteImageDataUrl: String? = null

    private var totalBrainLatencySum = 0L

    init {
        viewModelScope.launch { refreshHealth() }
    }

    private fun nowTime(): String =
        LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm:ss"))

    private fun log(moduleName: String, level: String, message: String) {
        val entry = ExecutionLogEntry(
            id = "log-${System.currentTimeMillis()}-${(0..999).random()}",
            timestamp = nowTime(),
            moduleName = moduleName,
            level = level,
            message = message
        )
        _uiState.update { it.copy(executionLogs = (listOf(entry) + it.executionLogs).take(60)) }
    }

    private fun setModuleStatus(id: ZyvraModuleId, status: ModuleRuntimeStatus, activity: String? = null) {
        _uiState.update { st ->
            st.copy(
                modules = st.modules.map { m ->
                    if (m.id == id) m.copy(status = status, lastActivity = activity ?: m.lastActivity) else m
                }
            )
        }
    }

    fun selectTab(tab: WorkspaceTab) {
        _uiState.update { it.copy(activeTab = tab) }
    }

    fun dismissBanners() {
        _uiState.update { it.copy(completionBanner = null, errorBanner = null) }
    }

    fun setTtsEnabled(enabled: Boolean) {
        if (!enabled) voiceEngine.stopSpeaking()
        _uiState.update { it.copy(ttsEnabled = enabled) }
    }

    fun setLanguageMode(mode: LanguageMode) {
        val updated = _uiState.value.voiceSettings.copy(languageMode = mode)
        localStore.saveVoiceSettings(updated)
        _uiState.update { it.copy(languageMode = mode, voiceSettings = updated) }
    }

    fun setBrainModel(model: BrainModelId) {
        localStore.saveBrainModel(model)
        _uiState.update { it.copy(brainModel = model) }
        log("AI Brain Module", "info", "Switched model to ${model.label}")
    }

    fun updateVoiceSettings(transform: (VoiceSettings) -> VoiceSettings) {
        val updated = transform(_uiState.value.voiceSettings)
        localStore.saveVoiceSettings(updated)
        _uiState.update { it.copy(voiceSettings = updated, languageMode = updated.languageMode) }
    }

    fun updateBackendUrl(url: String) {
        val clean = url.trim().trimEnd('/')
        if (clean.isBlank()) return
        localStore.setBackendUrl(clean)
        _uiState.update { it.copy(backendUrl = clean) }
        viewModelScope.launch { refreshHealth() }
    }

    suspend fun refreshHealth() {
        val health = repository.checkHealth()
        _uiState.update {
            it.copy(
                apiKeyConfigured = health.apiKeyConfigured,
                apiPingMessage = health.message,
                apiPingOk = health.ok
            )
        }
    }

    fun testApiConnection() {
        viewModelScope.launch {
            _uiState.update { it.copy(apiPingMessage = "Testing Gemini backend...", apiPingOk = null) }
            val result = repository.testConnection()
            _uiState.update {
                it.copy(
                    apiKeyConfigured = result.apiKeyConfigured,
                    apiPingMessage = result.message,
                    apiPingOk = result.ok
                )
            }
            log("Tool Calling", if (result.ok) "success" else "error", result.message)
        }
    }

    fun setPermissionPolicy(transform: (PermissionPolicyState) -> PermissionPolicyState, logLabel: String) {
        val updated = transform(_uiState.value.permissions)
        localStore.savePolicies(updated)
        val entry = SecurityLogEntry(Instant.now().toString(), logLabel, "safe")
        _uiState.update {
            it.copy(
                permissions = updated,
                securityLogs = (listOf(entry) + it.securityLogs).take(50)
            )
        }
    }

    fun executeCommand(
        rawCommand: String,
        templateType: WebsiteTemplateId = WebsiteTemplateId.CUSTOM
    ) {
        val command = rawCommand.trim()
        if (command.isEmpty()) return

        // Quick local voice hardware stop triggers
        val lower = command.lowercase()
        if (listOf("कैमरा बंद", "stop camera", "close camera").any { it in lower }) {
            stopCamera()
            addAssistantMsg("ठीक है, कैमरा अभी बंद कर दिया गया है।", "Live camera turned off.", "Live Vision")
            return
        }

        activeTaskJob?.cancel()
        pausedGate?.complete(Unit)
        pausedGate = null

        activeTaskJob = viewModelScope.launch {
            runCommandPipeline(command, templateType)
        }
    }

    fun retryLastCommand() {
        val last = _uiState.value.lastCommand
        if (last.isNotBlank()) executeCommand(last)
    }

    fun pauseTask() {
        if (_uiState.value.agentState in setOf(AgentState.THINKING, AgentState.PLANNING, AgentState.EXECUTING)) {
            pausedGate = CompletableDeferred()
            _uiState.update {
                it.copy(
                    agentState = AgentState.PAUSED,
                    progress = it.progress.copy(paused = true, statusHi = "कार्य अस्थायी रूप से रोका गया है (Paused)")
                )
            }
            log("Autonomous Agent", "warn", "Task paused by user.")
        }
    }

    fun resumeTask() {
        if (_uiState.value.agentState == AgentState.PAUSED) {
            pausedGate?.complete(Unit)
            pausedGate = null
            _uiState.update {
                it.copy(
                    agentState = AgentState.EXECUTING,
                    progress = it.progress.copy(paused = false, statusHi = "कार्य पुनः शुरू हो गया है...")
                )
            }
            log("Autonomous Agent", "info", "Task resumed by user.")
        }
    }

    fun resolvePendingPermission(approved: Boolean) {
        permissionGate?.complete(approved)
        permissionGate = null
        _uiState.update { it.copy(pendingPermission = null) }
    }

    fun emergencyStopAll() {
        activeTaskJob?.cancel()
        activeTaskJob = null
        pausedGate?.cancel()
        pausedGate = null
        permissionGate?.complete(false)
        permissionGate = null

        voiceEngine.stopDictation()
        voiceEngine.stopWakeWord()
        voiceEngine.stopLiveVoice()
        voiceEngine.stopSpeaking()
        stopCamera()

        _uiState.update {
            it.copy(
                agentState = AgentState.IDLE,
                voiceLevel = 0f,
                dictating = false,
                liveVoiceActive = false,
                wakeWordActive = false,
                pendingPermission = null,
                liveTranscript = LiveTranscriptState(),
                progress = LiveProgressState(statusHi = "सभी सेंसर और कार्य सुरक्षित रोके गए।"),
                securityLogs = (listOf(SecurityLogEntry(Instant.now().toString(), "EMERGENCY STOP ALL triggered", "warn")) + it.securityLogs).take(50)
            )
        }
        log("Security System", "warn", "Emergency Stop executed — all sensors & tasks halted.")
    }

    private suspend fun checkPauseGate() {
        val gate = pausedGate ?: return
        gate.await()
    }

    private suspend fun runCommandPipeline(command: String, templateType: WebsiteTemplateId) {
        val cmdMsg = ConversationMessage("u-${System.currentTimeMillis()}", "user", command, null, nowTime(), "Voice/Text")
        _uiState.update { st ->
            st.copy(
                lastCommand = command,
                agentState = AgentState.THINKING,
                errorBanner = null,
                completionBanner = null,
                messages = st.messages + cmdMsg,
                progress = LiveProgressState(
                    active = true,
                    percent = 12,
                    activeModule = "AI Brain Module",
                    statusHi = "निर्देश समझा जा रहा है...",
                    statusEn = "Understanding instruction..."
                ),
                performance = st.performance.copy(totalTasks = st.performance.totalTasks + 1)
            )
        }
        setModuleStatus(ZyvraModuleId.AI_BRAIN, ModuleRuntimeStatus.ACTIVE, command.take(36))

        try {
            val stSnapshot = _uiState.value
            val brain = repository.think(
                prompt = command,
                memories = stSnapshot.memories,
                history = stSnapshot.messages,
                languageMode = stSnapshot.languageMode,
                model = stSnapshot.brainModel
            )
            checkPauseGate()

            totalBrainLatencySum += brain.latencyMs
            val newCalls = _uiState.value.performance.brainCalls + 1
            _uiState.update {
                it.copy(
                    performance = it.performance.copy(
                        brainCalls = newCalls,
                        lastBrainLatencyMs = brain.latencyMs,
                        avgBrainLatencyMs = totalBrainLatencySum / newCalls
                    )
                )
            }
            setModuleStatus(ZyvraModuleId.AI_BRAIN, ModuleRuntimeStatus.READY, "Intent: ${brain.intentType.wireValue}")

            if (!brain.clarificationQuestion.isNullOrBlank()) {
                val askMsg = ConversationMessage(
                    "a-${System.currentTimeMillis()}",
                    "assistant",
                    brain.clarificationQuestion,
                    brain.replyEnglish,
                    nowTime(),
                    "Clarification"
                )
                _uiState.update {
                    it.copy(
                        agentState = AgentState.IDLE,
                        messages = it.messages + askMsg,
                        progress = LiveProgressState(percent = 100, statusHi = "स्पष्टीकरण आवश्यक है")
                    )
                }
                speakIfEnabled(brain.clarificationQuestion)
                return
            }

            // Planning
            _uiState.update {
                it.copy(
                    agentState = AgentState.PLANNING,
                    progress = it.progress.copy(percent = 30, activeModule = "Task Planner Module", statusHi = "चरणबद्ध योजना बन रही है...")
                )
            }
            setModuleStatus(ZyvraModuleId.TASK_PLANNER, ModuleRuntimeStatus.ACTIVE)
            val plan = repository.createPlan(brain.actionQuery.ifBlank { command }, brain.intentType)
            _uiState.update { it.copy(currentPlan = plan) }
            setModuleStatus(ZyvraModuleId.TASK_PLANNER, ModuleRuntimeStatus.READY, plan.planTitle)

            // Route to Vision / Screen AI / Media Studio directly when requested
            when (brain.intentType) {
                IntentType.VISION_ANALYZE -> {
                    _uiState.update {
                        it.copy(
                            activeTab = WorkspaceTab.VISION,
                            agentState = AgentState.IDLE,
                            progress = LiveProgressState(percent = 100, statusHi = "Live Camera Vision टैब तैयार है")
                        )
                    }
                    setModuleStatus(ZyvraModuleId.LIVE_VISION, ModuleRuntimeStatus.ACTIVE, "Vision Tab opened")
                    finalizeSuccess(command, brain, null, WorkspaceTab.VISION)
                    return
                }
                IntentType.SCREEN_ANALYZE -> {
                    _uiState.update {
                        it.copy(
                            activeTab = WorkspaceTab.VISION,
                            agentState = AgentState.IDLE,
                            progress = LiveProgressState(percent = 100, statusHi = "Screen AI टैब तैयार है")
                        )
                    }
                    setModuleStatus(ZyvraModuleId.SCREEN_AI, ModuleRuntimeStatus.ACTIVE, "Screen AI ready")
                    finalizeSuccess(command, brain, null, WorkspaceTab.VISION)
                    return
                }
                IntentType.MEDIA_STUDIO -> {
                    _uiState.update { it.copy(activeTab = WorkspaceTab.STUDIO) }
                    generateStudioArt(brain.actionQuery.ifBlank { command }, ZyvraConstants.STUDIO_STYLES.first())
                    finalizeSuccess(command, brain, null, WorkspaceTab.STUDIO)
                    return
                }
                else -> Unit
            }

            // Security check
            val assessment = SecurityClassifier.assessCommand(command, brain.intentType)
            var approvedByUser = false
            if (assessment.requiresApproval) {
                if (!_uiState.value.permissions.mobileControl) {
                    throw SecurityException("Mobile Control permission is disabled in Guard tab.")
                }
                val reqId = "perm-${System.currentTimeMillis()}"
                val gate = CompletableDeferred<Boolean>()
                permissionGate = gate
                _uiState.update {
                    it.copy(
                        agentState = AgentState.AWAITING_PERMISSION,
                        pendingPermission = PendingPermissionRequest(reqId, command, assessment)
                    )
                }
                setModuleStatus(ZyvraModuleId.SECURITY_SYSTEM, ModuleRuntimeStatus.WAITING, assessment.actionLabel)
                approvedByUser = gate.await()
                if (!approvedByUser) {
                    setModuleStatus(ZyvraModuleId.SECURITY_SYSTEM, ModuleRuntimeStatus.READY, "Denied by user")
                    recordHistory(command, brain.intentType, HistoryStatus.DENIED, "सुरक्षा अनुमति अस्वीकार की गई।", "Denied by user.")
                    _uiState.update {
                        it.copy(
                            agentState = AgentState.IDLE,
                            progress = LiveProgressState(statusHi = "उपयोगकर्ता ने कार्रवाई रोक दी।")
                        )
                    }
                    addAssistantMsg("ठीक है, मैंने बिना अनुमति यह मोबाइल एक्शन नहीं चलाया।", "Action cancelled per your security choice.", "Security Guard")
                    return
                }
            }

            // Execution
            checkPauseGate()
            _uiState.update {
                it.copy(
                    agentState = AgentState.EXECUTING,
                    progress = it.progress.copy(percent = 65, activeModule = "Tool Calling Module", statusHi = "टूल चलाया जा रहा है...")
                )
            }
            setModuleStatus(ZyvraModuleId.TOOL_CALLING, ModuleRuntimeStatus.ACTIVE, brain.intentType.wireValue)

            var deliverable: Deliverable? = null
            var targetTab: WorkspaceTab? = null

            when (brain.intentType) {
                IntentType.BUILD_WEBSITE -> {
                    setModuleStatus(ZyvraModuleId.WEBSITE_BUILDER, ModuleRuntimeStatus.ACTIVE)
                    deliverable = repository.buildWebsite(brain.actionQuery.ifBlank { command }, templateType, embeddedWebsiteImageDataUrl)
                    targetTab = WorkspaceTab.DELIVERABLE
                    setModuleStatus(ZyvraModuleId.WEBSITE_BUILDER, ModuleRuntimeStatus.READY, deliverable.title)
                }
                IntentType.BUILD_ANDROID -> {
                    setModuleStatus(ZyvraModuleId.ANDROID_BUILDER, ModuleRuntimeStatus.ACTIVE)
                    deliverable = repository.buildAndroidApp(brain.actionQuery.ifBlank { command })
                    targetTab = WorkspaceTab.DELIVERABLE
                    setModuleStatus(ZyvraModuleId.ANDROID_BUILDER, ModuleRuntimeStatus.READY, deliverable.appName)
                }
                IntentType.WEB_SEARCH -> {
                    setModuleStatus(ZyvraModuleId.WEB_SEARCH, ModuleRuntimeStatus.ACTIVE)
                    deliverable = repository.searchWeb(brain.actionQuery.ifBlank { command })
                    targetTab = WorkspaceTab.DELIVERABLE
                    setModuleStatus(ZyvraModuleId.WEB_SEARCH, ModuleRuntimeStatus.READY, deliverable.query)
                }
                IntentType.URL_READ -> {
                    setModuleStatus(ZyvraModuleId.WEB_SEARCH, ModuleRuntimeStatus.ACTIVE)
                    val urlMatch = Regex("https?://\\S+", RegexOption.IGNORE_CASE).find(command)?.value ?: brain.actionQuery
                    deliverable = repository.readUrl(urlMatch, command)
                    targetTab = WorkspaceTab.DELIVERABLE
                    setModuleStatus(ZyvraModuleId.WEB_SEARCH, ModuleRuntimeStatus.READY, deliverable.url)
                }
                IntentType.MOBILE_CONTROL -> {
                    setModuleStatus(ZyvraModuleId.MOBILE_CONTROL, ModuleRuntimeStatus.ACTIVE)
                    deliverable = mobileControl.executeApproved(
                        appTarget = brain.mobileAppTarget ?: assessment.targetApp,
                        actionDescription = brain.mobileActionDescription ?: command,
                        approvedByUser = approvedByUser
                    )
                    targetTab = WorkspaceTab.DELIVERABLE
                    setModuleStatus(ZyvraModuleId.MOBILE_CONTROL, ModuleRuntimeStatus.READY, deliverable.appTarget)
                }
                IntentType.MEMORY_SAVE -> {
                    val mKey = brain.memoryKey ?: "Preference"
                    val mVal = brain.memoryValue ?: command
                    addMemoryManual(mKey, mVal)
                    targetTab = WorkspaceTab.DATA
                }
                else -> Unit
            }

            setModuleStatus(ZyvraModuleId.TOOL_CALLING, ModuleRuntimeStatus.READY)
            finalizeSuccess(command, brain, deliverable, targetTab)
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Throwable) {
            val hindi = repository.explainErrorInSimpleHindi(err.message ?: "Error")
            log("AI Agent", "error", "${hindi.titleHi}: ${err.message}")
            recordHistory(command, IntentType.CHAT, HistoryStatus.FAILED, hindi.titleHi, err.message ?: "Failed")
            _uiState.update {
                it.copy(
                    agentState = AgentState.ERROR,
                    progress = LiveProgressState(percent = 0, statusHi = hindi.titleHi),
                    performance = it.performance.copy(failedTasks = it.performance.failedTasks + 1),
                    errorBanner = FriendlyErrorBanner(
                        id = "err-${System.currentTimeMillis()}",
                        titleHi = hindi.titleHi,
                        titleEn = err.message ?: "Execution failed",
                        suggestion = hindi.suggestionHi,
                        canRetry = true
                    )
                )
            }
            addAssistantMsg("⚠️ ${hindi.titleHi}\n${hindi.detailHi}\n💡 ${hindi.suggestionHi}", err.message ?: "Error", "Error Recovery")
        }
    }

    private fun finalizeSuccess(
        command: String,
        brain: com.zyvrax.assistant.model.BrainResult,
        deliverable: Deliverable?,
        targetTab: WorkspaceTab?
    ) {
        val summaryLine = when (deliverable) {
            is Deliverable.Website -> "🌐 ${deliverable.title} (${deliverable.review?.summaryEn ?: "Ready"})"
            is Deliverable.AndroidApp -> "📱 ${deliverable.appName} (${deliverable.files.size} files)"
            is Deliverable.Search -> "🔍 ${deliverable.citations.size} sources found"
            is Deliverable.UrlRead -> "🔗 Summarized ${deliverable.url}"
            is Deliverable.MobileControl -> "📱 ${deliverable.launchStatus}"
            null -> brain.replyEnglish
        }

        val completedPlan = _uiState.value.currentPlan?.let { plan ->
            plan.copy(steps = plan.steps.map { it.copy(status = StepStatus.COMPLETED) })
        }

        recordHistory(command, brain.intentType, HistoryStatus.COMPLETED, brain.replyHindi, brain.replyEnglish, summaryLine)
        addAssistantMsg(brain.replyHindi, brain.replyEnglish, "ZYVRA X")

        _uiState.update { st ->
            st.copy(
                agentState = AgentState.IDLE,
                currentPlan = completedPlan,
                latestDeliverable = deliverable ?: st.latestDeliverable,
                activeTab = targetTab ?: st.activeTab,
                progress = LiveProgressState(active = false, percent = 100, activeModule = "Autonomous AI Agent", statusHi = "कार्य सफलतापूर्वक पूरा हुआ ✅", statusEn = "Completed"),
                performance = st.performance.copy(completedTasks = st.performance.completedTasks + 1),
                completionBanner = TaskCompletionBanner(
                    id = "done-${System.currentTimeMillis()}",
                    titleHi = "कार्य पूरा हुआ",
                    titleEn = brain.intentType.wireValue,
                    detail = summaryLine,
                    deliverableTab = targetTab
                )
            )
        }

        val speechText = when (deliverable) {
            is Deliverable.Search -> "${brain.replyHindi} ${deliverable.summary.take(260)}"
            is Deliverable.UrlRead -> "${brain.replyHindi} ${deliverable.summary.take(260)}"
            else -> brain.replyHindi
        }
        speakIfEnabled(speechText)
    }

    private fun addAssistantMsg(hi: String, en: String?, tag: String) {
        val msg = ConversationMessage("a-${System.currentTimeMillis()}-${(0..99).random()}", "assistant", hi, en, nowTime(), tag)
        _uiState.update { it.copy(messages = (it.messages + msg).takeLast(50)) }
    }

    private fun speakIfEnabled(text: String) {
        if (!_uiState.value.ttsEnabled || text.isBlank()) return
        setModuleStatus(ZyvraModuleId.TEXT_TO_SPEECH, ModuleRuntimeStatus.ACTIVE)
        voiceEngine.speak(
            text = text,
            settings = _uiState.value.voiceSettings,
            onStart = {
                _uiState.update { it.copy(agentState = AgentState.SPEAKING) }
            },
            onAmplitude = { lvl ->
                _uiState.update { it.copy(voiceLevel = lvl) }
            },
            onEnd = {
                setModuleStatus(ZyvraModuleId.TEXT_TO_SPEECH, ModuleRuntimeStatus.READY)
                _uiState.update { st ->
                    st.copy(
                        voiceLevel = 0f,
                        agentState = if (st.agentState == AgentState.SPEAKING) AgentState.IDLE else st.agentState
                    )
                }
            }
        )
    }

    // Voice Controls
    fun toggleDictation() {
        if (!_uiState.value.permissions.microphone) {
            log("Security System", "warn", "Microphone blocked by Guard policy.")
            return
        }
        if (_uiState.value.dictating) {
            voiceEngine.stopDictation()
            _uiState.update { it.copy(dictating = false, agentState = AgentState.IDLE, voiceLevel = 0f) }
            return
        }
        setModuleStatus(ZyvraModuleId.SPEECH_TO_TEXT, ModuleRuntimeStatus.ACTIVE)
        _uiState.update {
            it.copy(
                dictating = true,
                agentState = AgentState.LISTENING,
                liveTranscript = LiveTranscriptState(active = true, source = "dictation", userText = "")
            )
        }
        voiceEngine.startDictation(
            languageMode = _uiState.value.languageMode,
            onInterim = { partial ->
                _uiState.update { it.copy(liveTranscript = LiveTranscriptState(true, "dictation", partial, "")) }
            },
            onFinal = { finalText ->
                _uiState.update { it.copy(liveTranscript = LiveTranscriptState(false, "dictation", finalText, "")) }
                executeCommand(finalText)
            },
            onAmplitude = { lvl -> _uiState.update { it.copy(voiceLevel = lvl) } },
            onError = { errMsg ->
                log("Speech-to-Text", "warn", errMsg)
                _uiState.update {
                    it.copy(
                        dictating = false,
                        agentState = AgentState.IDLE,
                        errorBanner = FriendlyErrorBanner("mic-err", "माइक्रोफोन सूचना", errMsg, "बोलने के लिए Mic अनुमति दें या टाइप करें।", false)
                    )
                }
            },
            onEnd = {
                setModuleStatus(ZyvraModuleId.SPEECH_TO_TEXT, ModuleRuntimeStatus.READY)
                _uiState.update { st ->
                    st.copy(
                        dictating = false,
                        voiceLevel = 0f,
                        agentState = if (st.agentState == AgentState.LISTENING) AgentState.IDLE else st.agentState
                    )
                }
            }
        )
    }

    fun toggleLiveVoiceSession() {
        if (_uiState.value.liveVoiceActive) {
            voiceEngine.stopLiveVoice()
            setModuleStatus(ZyvraModuleId.VOICE_RECOGNITION, ModuleRuntimeStatus.READY)
            _uiState.update {
                it.copy(liveVoiceActive = false, agentState = AgentState.IDLE, voiceLevel = 0f, liveTranscript = LiveTranscriptState())
            }
            return
        }
        if (!_uiState.value.permissions.microphone) return
        setModuleStatus(ZyvraModuleId.VOICE_RECOGNITION, ModuleRuntimeStatus.ACTIVE)
        _uiState.update {
            it.copy(
                liveVoiceActive = true,
                agentState = AgentState.LISTENING,
                liveTranscript = LiveTranscriptState(active = true, source = "live_voice")
            )
        }
        voiceEngine.startLiveVoice(
            settings = _uiState.value.voiceSettings,
            onStatus = { status, detail ->
                log("Live Voice", if (status == "error") "error" else "info", detail)
                if (status == "error" || status == "disconnected") {
                    _uiState.update {
                        it.copy(
                            liveVoiceActive = false,
                            agentState = AgentState.IDLE,
                            voiceLevel = 0f,
                            errorBanner = if (status == "error") FriendlyErrorBanner("live-err", "Live Voice त्रुटि", detail, "Guard टैब में कनेक्शन जांचें।", false) else null
                        )
                    }
                }
            },
            onInputTranscript = { txt ->
                _uiState.update {
                    it.copy(liveTranscript = it.liveTranscript.copy(active = true, userText = "${it.liveTranscript.userText} $txt".trim()))
                }
            },
            onOutputTranscript = { txt ->
                _uiState.update {
                    it.copy(agentState = AgentState.SPEAKING, liveTranscript = it.liveTranscript.copy(active = true, assistantText = "${it.liveTranscript.assistantText}$txt"))
                }
            },
            onTurnComplete = {
                val lt = _uiState.value.liveTranscript
                if (lt.userText.isNotBlank() || lt.assistantText.isNotBlank()) {
                    val u = lt.userText.ifBlank { "(Voice Input)" }
                    val a = lt.assistantText.ifBlank { "(Spoken Reply)" }
                    _uiState.update { st ->
                        st.copy(
                            agentState = AgentState.LISTENING,
                            messages = st.messages +
                                ConversationMessage("lu-${System.currentTimeMillis()}", "user", u, null, nowTime(), "Live Voice") +
                                ConversationMessage("la-${System.currentTimeMillis()}", "assistant", a, null, nowTime(), "Live Voice"),
                            liveTranscript = LiveTranscriptState(active = true, source = "live_voice")
                        )
                    }
                }
            },
            onAmplitude = { lvl -> _uiState.update { it.copy(voiceLevel = lvl) } }
        )
    }

    fun toggleWakeWord() {
        if (_uiState.value.wakeWordActive) {
            voiceEngine.stopWakeWord()
            _uiState.update { it.copy(wakeWordActive = false) }
            return
        }
        if (!_uiState.value.permissions.microphone) return
        _uiState.update { it.copy(wakeWordActive = true) }
        voiceEngine.startWakeWordLoop(
            onWakeDetected = { cmd ->
                if (!cmd.isNullOrBlank()) executeCommand(cmd)
                else addAssistantMsg("जी भैया लाल जी, बोलिए मैं सुन रही हूँ!", "Listening for your command!", "Wake Word")
            },
            onError = { err ->
                log("Wake Word", "warn", err)
                _uiState.update { it.copy(wakeWordActive = false) }
            }
        )
    }

    // Website & Deliverable Tools
    fun setEmbeddedWebsiteImage(uri: Uri) {
        viewModelScope.launch {
            val bmp = MediaAndBitmapStudio.decodeUriToBitmap(getApplication<Application>().contentResolver, uri, 800)
            if (bmp != null) {
                embeddedWebsiteImageDataUrl = MediaAndBitmapStudio.bitmapToBase64DataUrl(bmp, 80)
                log("Website Builder", "info", "Embedded uploaded photo for website hero.")
            }
        }
    }

    fun updateWebsiteCode(newHtml: String) {
        val current = _uiState.value.latestDeliverable as? Deliverable.Website ?: return
        val updated = current.copy(htmlCode = newHtml, review = repository.reviewWebsiteCode(newHtml))
        _uiState.update { it.copy(latestDeliverable = updated) }
    }

    fun runDeliverableReview() {
        val current = _uiState.value.latestDeliverable ?: return
        val updated: Deliverable = when (current) {
            is Deliverable.Website -> current.copy(review = repository.reviewWebsiteCode(current.htmlCode))
            is Deliverable.AndroidApp -> current.copy(review = repository.reviewAndroidProject(current.files))
            else -> return
        }
        _uiState.update { it.copy(latestDeliverable = updated) }
    }

    // Live Camera & Vision (Module 12)
    fun toggleCamera() {
        val next = !_uiState.value.cameraActive
        if (!next) {
            stopCamera()
            return
        }
        if (!_uiState.value.permissions.camera) {
            _uiState.update { it.copy(cameraError = "Camera permission is disabled in Guard tab.") }
            return
        }
        _uiState.update { it.copy(cameraActive = true, cameraError = "") }
        setModuleStatus(ZyvraModuleId.LIVE_VISION, ModuleRuntimeStatus.ACTIVE, "CameraX Live")
    }

    fun stopCamera() {
        continuousVisionJob?.cancel()
        continuousVisionJob = null
        _uiState.update { it.copy(cameraActive = false, cameraContinuous = false, cameraTorch = false) }
        setModuleStatus(ZyvraModuleId.LIVE_VISION, ModuleRuntimeStatus.READY)
    }

    fun switchCameraLens() {
        _uiState.update { it.copy(cameraRear = !it.cameraRear) }
    }

    fun setCameraZoom(zoom: Float) {
        _uiState.update { it.copy(cameraZoom = zoom.coerceIn(1f, 3f)) }
    }

    fun toggleCameraTorch() {
        _uiState.update { it.copy(cameraTorch = !it.cameraTorch) }
    }

    fun analyzeCameraBitmap(bitmap: Bitmap, question: String, source: String = "camera_single") {
        if (_uiState.value.cameraAnalyzing) return
        viewModelScope.launch {
            _uiState.update { it.copy(cameraAnalyzing = true, cameraError = "") }
            runCatching {
                val dataUrl = MediaAndBitmapStudio.bitmapToBase64DataUrl(bitmap, 80)
                val prev = _uiState.value.visionHistory.firstOrNull()?.descriptionEn.orEmpty()
                repository.analyzeVisionFrame(
                    dataUrl,
                    question.ifBlank { "Describe objects, text (OCR), and colors visible in front of the camera." },
                    prev,
                    source
                )
            }.onSuccess { result ->
                _uiState.update {
                    it.copy(
                        cameraAnalyzing = false,
                        visionHistory = (listOf(result) + it.visionHistory).take(20)
                    )
                }
                if (_uiState.value.ttsEnabled && result.descriptionHi.isNotBlank()) {
                    speakIfEnabled(result.descriptionHi)
                }
            }.onFailure { err ->
                _uiState.update { it.copy(cameraAnalyzing = false, cameraError = err.message ?: "Vision analysis failed") }
            }
        }
    }

    fun setContinuousVision(enabled: Boolean, captureCallback: () -> Unit) {
        continuousVisionJob?.cancel()
        if (!enabled) {
            _uiState.update { it.copy(cameraContinuous = false) }
            return
        }
        _uiState.update { it.copy(cameraContinuous = true) }
        continuousVisionJob = viewModelScope.launch {
            while (_uiState.value.cameraContinuous && _uiState.value.cameraActive) {
                captureCallback()
                delay(4500)
            }
        }
    }

    // Screen AI (Module 13)
    fun loadScreenBitmapFromUri(uri: Uri) {
        viewModelScope.launch {
            val bmp = MediaAndBitmapStudio.decodeUriToBitmap(getApplication<Application>().contentResolver, uri, 1024)
            _uiState.update { it.copy(uploadedScreenBitmap = bmp, screenError = if (bmp == null) "Could not load screenshot." else "") }
        }
    }

    fun clearScreenBitmap() {
        _uiState.update { it.copy(uploadedScreenBitmap = null, screenError = "") }
    }

    fun analyzeUploadedScreen(question: String) {
        val bmp = _uiState.value.uploadedScreenBitmap ?: return
        if (_uiState.value.screenAnalyzing) return
        viewModelScope.launch {
            _uiState.update { it.copy(screenAnalyzing = true, screenError = "") }
            setModuleStatus(ZyvraModuleId.SCREEN_AI, ModuleRuntimeStatus.ACTIVE)
            runCatching {
                val dataUrl = MediaAndBitmapStudio.bitmapToBase64DataUrl(bmp, 85)
                repository.analyzeScreen(
                    dataUrl,
                    question.ifBlank { "Read text, explain buttons/menus, and guide next steps in Hindi." }
                )
            }.onSuccess { res ->
                setModuleStatus(ZyvraModuleId.SCREEN_AI, ModuleRuntimeStatus.READY)
                _uiState.update { it.copy(screenAnalyzing = false, screenHistory = (listOf(res) + it.screenHistory).take(15)) }
                if (_uiState.value.ttsEnabled && res.descriptionHi.isNotBlank()) speakIfEnabled(res.descriptionHi)
            }.onFailure { err ->
                setModuleStatus(ZyvraModuleId.SCREEN_AI, ModuleRuntimeStatus.ERROR)
                _uiState.update { it.copy(screenAnalyzing = false, screenError = err.message ?: "Screen analysis failed") }
            }
        }
    }

    // Media Studio (Module 14)
    fun generateStudioArt(prompt: String, style: String) {
        if (prompt.isBlank() || _uiState.value.studioGenerating) return
        viewModelScope.launch {
            _uiState.update { it.copy(studioGenerating = true, studioError = "") }
            setModuleStatus(ZyvraModuleId.MEDIA_STUDIO, ModuleRuntimeStatus.ACTIVE)
            runCatching {
                repository.generateMediaArt(prompt, style)
            }.onSuccess { (title, svgCode) ->
                val asset = MediaStudioAsset(
                    id = "svg-${System.currentTimeMillis()}",
                    kind = "svg",
                    title = title,
                    mimeType = "image/svg+xml",
                    svgCode = svgCode,
                    createdAt = Instant.now().toString()
                )
                setModuleStatus(ZyvraModuleId.MEDIA_STUDIO, ModuleRuntimeStatus.READY, title)
                _uiState.update {
                    it.copy(
                        studioGenerating = false,
                        studioTitle = title,
                        studioSvgCode = svgCode,
                        studioAssets = (listOf(asset) + it.studioAssets).take(20)
                    )
                }
            }.onFailure { err ->
                setModuleStatus(ZyvraModuleId.MEDIA_STUDIO, ModuleRuntimeStatus.ERROR)
                _uiState.update { it.copy(studioGenerating = false, studioError = err.message ?: "AI art failed") }
            }
        }
    }

    fun loadStudioBitmapFromUri(uri: Uri) {
        viewModelScope.launch {
            val bmp = MediaAndBitmapStudio.decodeUriToBitmap(getApplication<Application>().contentResolver, uri, 1024)
            if (bmp != null) {
                val edited = MediaAndBitmapStudio.applyEdits(bmp, _uiState.value.studioEditParams, 1, false)
                _uiState.update {
                    it.copy(
                        studioSourceBitmap = bmp,
                        studioEditedBitmap = edited,
                        studioSvgCode = null,
                        studioTitle = "Uploaded Image"
                    )
                }
            }
        }
    }

    fun updateStudioEditParams(transform: (MediaEditParams) -> MediaEditParams) {
        val next = transform(_uiState.value.studioEditParams)
        val src = _uiState.value.studioSourceBitmap
        val edited = src?.let { MediaAndBitmapStudio.applyEdits(it, next, 1, false) }
        _uiState.update { it.copy(studioEditParams = next, studioEditedBitmap = edited) }
    }

    fun renderStudioExport(scaleMultiplier: Int, cropSquare: Boolean) {
        val src = _uiState.value.studioSourceBitmap ?: return
        val edited = MediaAndBitmapStudio.applyEdits(src, _uiState.value.studioEditParams, scaleMultiplier, cropSquare)
        val asset = MediaStudioAsset(
            id = "img-${System.currentTimeMillis()}",
            kind = "image",
            title = "${_uiState.value.studioTitle} (${scaleMultiplier}x)",
            mimeType = "image/png",
            createdAt = Instant.now().toString()
        )
        _uiState.update {
            it.copy(
                studioEditedBitmap = edited,
                studioAssets = (listOf(asset) + it.studioAssets).take(20)
            )
        }
    }

    fun speakStudioCaption() {
        speakIfEnabled(_uiState.value.studioEditParams.captionText)
    }

    // Memory & History (Modules 16 & 18)
    fun addMemoryManual(key: String, value: String) {
        val k = key.trim()
        val v = value.trim()
        if (k.isEmpty() || v.isEmpty()) return
        val item = MemoryItem("mem-${System.currentTimeMillis()}", k, v, "fact", false, Instant.now().toString())
        val updated = (_uiState.value.memories.filterNot { !it.pinned && it.key.equals(k, true) }) + item
        localStore.saveMemories(updated)
        _uiState.update { it.copy(memories = updated) }
        setModuleStatus(ZyvraModuleId.MEMORY_SYSTEM, ModuleRuntimeStatus.READY, "Saved $k")
    }

    fun updateMemory(id: String, newValue: String) {
        val clean = newValue.trim()
        if (clean.isEmpty()) return
        val updated = _uiState.value.memories.map {
            if (it.id == id && !it.pinned) it.copy(value = clean, updatedAt = Instant.now().toString()) else it
        }
        localStore.saveMemories(updated)
        _uiState.update { it.copy(memories = updated) }
    }

    fun deleteMemory(id: String) {
        val updated = _uiState.value.memories.filterNot { it.id == id && !it.pinned }
        localStore.saveMemories(updated)
        _uiState.update { it.copy(memories = updated) }
    }

    fun exportMemoriesJson(): String {
        val arr = JSONArray()
        _uiState.value.memories.forEach { m ->
            arr.put(JSONObject().apply {
                put("id", m.id); put("key", m.key); put("value", m.value)
                put("category", m.category); put("pinned", m.pinned); put("updatedAt", m.updatedAt)
            })
        }
        return JSONObject().put("exportedAt", Instant.now().toString()).put("memories", arr).toString(2)
    }

    fun importMemoriesJson(rawJson: String): Int {
        val parsed = JSONObject(rawJson)
        val arr = parsed.getJSONArray("memories")
        var added = 0
        for (i in 0 until arr.length()) {
            val obj = arr.getJSONObject(i)
            if (!obj.optBoolean("pinned", false)) {
                addMemoryManual(obj.getString("key"), obj.getString("value"))
                added++
            }
        }
        return added
    }

    private fun recordHistory(
        command: String,
        intentType: IntentType,
        status: HistoryStatus,
        replyHi: String,
        replyEn: String,
        deliverableSummary: String? = null
    ) {
        val entry = HistoryEntry(
            id = "hist-${System.currentTimeMillis()}-${(0..99).random()}",
            command = command,
            intentType = intentType,
            status = status,
            replyHi = replyHi,
            replyEn = replyEn,
            timestamp = Instant.now().toString(),
            deliverableSummary = deliverableSummary
        )
        val updated = (listOf(entry) + _uiState.value.history).take(80)
        localStore.saveHistory(updated)
        _uiState.update { it.copy(history = updated) }
        setModuleStatus(ZyvraModuleId.HISTORY_SYSTEM, ModuleRuntimeStatus.READY, "${updated.size} entries")
    }

    fun exportHistoryJson(): String {
        val arr = JSONArray()
        _uiState.value.history.forEach { e ->
            arr.put(JSONObject().apply {
                put("id", e.id); put("command", e.command); put("intentType", e.intentType.wireValue)
                put("status", e.status.name); put("replyHi", e.replyHi); put("timestamp", e.timestamp)
            })
        }
        return JSONObject().put("exportedAt", Instant.now().toString()).put("history", arr).toString(2)
    }

    fun clearHistory() {
        localStore.saveHistory(emptyList())
        _uiState.update { it.copy(history = emptyList()) }
    }

    fun runDiagnostics() {
        viewModelScope.launch {
            val health = repository.checkHealth()
            val checks = listOf(
                DiagnosticCheckResult("18 Modules Registry", _uiState.value.modules.size == 18, "${_uiState.value.modules.size}/18 modules active"),
                DiagnosticCheckResult("Creator Memory Seed", _uiState.value.memories.any { it.value.contains("Bhaiya Lal Pal") }, "Creator identity intact"),
                DiagnosticCheckResult("Backend Proxy Health", health.ok, health.message),
                DiagnosticCheckResult("Security Risk Classifier", SecurityClassifier.assessCommand("Open WhatsApp").requiresApproval, "Sensitive intents require confirmation"),
                DiagnosticCheckResult("Android Mic Permission", voiceEngine.hasMicPermission(), if (voiceEngine.hasMicPermission()) "RECORD_AUDIO granted" else "Grant Mic permission in Guard")
            )
            _uiState.update {
                it.copy(
                    diagnostics = DiagnosticReport(
                        ranAt = nowTime(),
                        passedCount = checks.count { c -> c.passed },
                        totalCount = checks.size,
                        checks = checks
                    )
                )
            }
        }
    }

    override fun onCleared() {
        super.onCleared()
        voiceEngine.release()
    }
}
