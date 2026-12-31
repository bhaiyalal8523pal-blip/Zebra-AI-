package com.zyvrax.assistant.model

enum class ZyvraModuleId(val wireId: String) {
    AI_BRAIN("ai_brain"),
    VOICE_RECOGNITION("voice_recognition"),
    SPEECH_TO_TEXT("speech_to_text"),
    TEXT_TO_SPEECH("text_to_speech"),
    AI_AGENT("ai_agent"),
    TASK_PLANNER("task_planner"),
    TOOL_CALLING("tool_calling"),
    WEB_SEARCH("web_search"),
    WEBSITE_BUILDER("website_builder"),
    ANDROID_BUILDER("android_builder"),
    MOBILE_CONTROL("mobile_control"),
    LIVE_VISION("live_vision"),
    SCREEN_AI("screen_ai"),
    MEDIA_STUDIO("media_studio"),
    LIVE_PROGRESS("live_progress"),
    MEMORY_SYSTEM("memory_system"),
    SECURITY_SYSTEM("security_system"),
    HISTORY_SYSTEM("history_system")
}

enum class ModuleRuntimeStatus { READY, ACTIVE, WAITING, ERROR }

data class ZyvraModuleInfo(
    val id: ZyvraModuleId,
    val index: Int,
    val name: String,
    val roleHi: String,
    val roleEn: String,
    val status: ModuleRuntimeStatus = ModuleRuntimeStatus.READY,
    val lastActivity: String? = null
)

enum class AgentState(val badgeLabel: String, val displayTitleHi: String) {
    IDLE("READY", "ZYVRA X VOICE ENGINE READY"),
    LISTENING("LISTENING", "सुन रहा हूँ — बोलिए..."),
    THINKING("THINKING", "AI BRAIN सोच रहा है..."),
    PLANNING("PLANNING", "TASK PLAN बन रहा है..."),
    EXECUTING("EXECUTING", "कार्य पूरा किया जा रहा है..."),
    PAUSED("PAUSED", "कार्य अभी PAUSED है"),
    SPEAKING("SPEAKING", "ZYVRA X बोल रहा है..."),
    AWAITING_PERMISSION("SECURITY GATE", "सुरक्षा अनुमति की प्रतीक्षा"),
    ERROR("ATTENTION", "ध्यान दें — समस्या आई")
}

enum class LanguageMode(val wireValue: String, val label: String) {
    BILINGUAL("bilingual", "HI + EN"),
    HINGLISH("hinglish", "Hinglish"),
    HINDI("hindi", "हिंदी"),
    ENGLISH("english", "English")
}

enum class BrainModelId(val wireId: String, val label: String) {
    GEMINI_4_HYDROGEN("gemini-4-hydrogen", "Gemini 4 Hydrogen (Default)"),
    GEMINI_3_5_FLASH_LITE("gemini-3.5-flash-lite", "Gemini 3.5 Flash Lite (Fast)")
}

enum class VoicePersona(
    val voiceName: String,
    val gender: String,
    val label: String
) {
    KORE("Kore", "female", "Kore (Female · Warm)"),
    AOEDE("Aoede", "female", "Aoede (Female · Bright)"),
    PUCK("Puck", "male", "Puck (Male · Dynamic)"),
    CHARON("Charon", "male", "Charon (Male · Deep)")
}

data class VoiceSettings(
    val gender: String = "female",
    val voiceName: String = "Kore",
    val speed: Float = 1.0f,
    val pitch: Float = 1.0f,
    val volume: Float = 1.0f,
    val languageMode: LanguageMode = LanguageMode.BILINGUAL,
    val wakeWordEnabled: Boolean = false
)

enum class IntentType(val wireValue: String) {
    CHAT("chat"),
    WEB_SEARCH("web_search"),
    URL_READ("url_read"),
    BUILD_WEBSITE("build_website"),
    BUILD_ANDROID("build_android"),
    MOBILE_CONTROL("mobile_control"),
    MEMORY_SAVE("memory_save"),
    VISION_ANALYZE("vision_analyze"),
    SCREEN_ANALYZE("screen_analyze"),
    MEDIA_STUDIO("media_studio");

    companion object {
        fun fromWire(value: String?): IntentType =
            entries.firstOrNull { it.wireValue == value } ?: CHAT
    }
}

data class BrainResult(
    val intentType: IntentType,
    val replyHindi: String,
    val replyEnglish: String,
    val actionQuery: String,
    val clarificationQuestion: String? = null,
    val mobileAppTarget: String? = null,
    val mobileActionDescription: String? = null,
    val memoryKey: String? = null,
    val memoryValue: String? = null,
    val latencyMs: Long = 0L
)

enum class StepStatus { PENDING, RUNNING, COMPLETED, DENIED, FAILED, CANCELLED }

data class TaskStep(
    val id: String,
    val titleHi: String,
    val titleEn: String,
    val moduleName: String,
    val toolName: String,
    val requiresApproval: Boolean,
    val status: StepStatus = StepStatus.PENDING
)

data class TaskPlan(
    val planTitle: String,
    val steps: List<TaskStep>
)

data class LiveProgressState(
    val active: Boolean = false,
    val paused: Boolean = false,
    val percent: Int = 0,
    val currentStepIndex: Int = 0,
    val totalSteps: Int = 0,
    val activeModule: String = "Autonomous AI Agent",
    val statusHi: String = "तैयार है — बोलें या निर्देश लिखें।",
    val statusEn: String = "Ready for Hindi, Hinglish & English commands."
)

data class SearchCitation(val title: String, val uri: String)

data class AndroidProjectFile(val path: String, val language: String, val content: String)

data class AndroidScreenPreview(
    val title: String,
    val subtitle: String,
    val primaryColor: String,
    val cards: List<String>,
    val actionLabel: String
)

data class CodeReviewCheck(val name: String, val passed: Boolean, val detail: String)

data class CodeReviewReport(
    val passed: Boolean,
    val checkedAt: String,
    val summaryHi: String,
    val summaryEn: String,
    val checks: List<CodeReviewCheck>,
    val errors: List<String>,
    val warnings: List<String>,
    val requiredApisOrServices: List<String>
)

enum class WebsiteTemplateId(val wireId: String, val label: String, val promptHint: String) {
    CUSTOM("custom", "Custom", "Responsive modern single-file HTML5 website"),
    PORTFOLIO("portfolio", "Portfolio", "Modern personal AI portfolio website for Bhaiya Lal Pal from Bahar Ganj"),
    BUSINESS("business", "Business", "Modern agency & service business landing page with pricing and testimonials"),
    LOGIN_SIGNUP("login_signup", "Login / Signup", "Clean authentication portal with interactive Login and Signup toggle tabs"),
    DASHBOARD("dashboard", "Dashboard", "Interactive analytics dashboard with cards, search filter, and stats charts"),
    CONTACT("contact", "Contact Page", "Responsive contact page with validated inquiry form and location card")
}

sealed interface Deliverable {
    data class Website(
        val title: String,
        val templateType: WebsiteTemplateId,
        val summaryHi: String,
        val summaryEn: String,
        val htmlCode: String,
        val review: CodeReviewReport?,
        val createdAt: String
    ) : Deliverable

    data class AndroidApp(
        val appName: String,
        val packageName: String,
        val summaryHi: String,
        val summaryEn: String,
        val files: List<AndroidProjectFile>,
        val screenPreview: AndroidScreenPreview?,
        val review: CodeReviewReport?,
        val createdAt: String
    ) : Deliverable

    data class Search(
        val query: String,
        val summary: String,
        val citations: List<SearchCitation>,
        val createdAt: String
    ) : Deliverable

    data class UrlRead(
        val url: String,
        val summary: String,
        val createdAt: String
    ) : Deliverable

    data class MobileControl(
        val appTarget: String,
        val actionDescription: String,
        val launchStatus: String,
        val executedAt: String,
        val approvedByUser: Boolean
    ) : Deliverable
}

data class MemoryItem(
    val id: String,
    val key: String,
    val value: String,
    val category: String = "fact",
    val pinned: Boolean = false,
    val updatedAt: String
)

enum class HistoryStatus { COMPLETED, PENDING, DENIED, FAILED, CANCELLED }

data class HistoryEntry(
    val id: String,
    val command: String,
    val intentType: IntentType,
    val status: HistoryStatus,
    val replyHi: String,
    val replyEn: String,
    val timestamp: String,
    val deliverableSummary: String? = null
)

data class SecurityAssessment(
    val level: String,
    val requiresApproval: Boolean,
    val reasonHi: String,
    val reasonEn: String,
    val actionLabel: String,
    val targetApp: String? = null
)

data class PendingPermissionRequest(
    val id: String,
    val command: String,
    val assessment: SecurityAssessment
)

data class PermissionPolicyState(
    val microphone: Boolean = true,
    val camera: Boolean = true,
    val screenCapture: Boolean = true,
    val mobileControl: Boolean = true,
    val clipboard: Boolean = false
)

data class SecurityLogEntry(
    val timestamp: String,
    val event: String,
    val level: String = "safe"
)

data class ConversationMessage(
    val id: String,
    val role: String,
    val textHi: String,
    val textEn: String? = null,
    val timestamp: String,
    val moduleTag: String? = null
)

data class ExecutionLogEntry(
    val id: String,
    val timestamp: String,
    val moduleName: String,
    val level: String,
    val message: String
)

data class LiveTranscriptState(
    val active: Boolean = false,
    val source: String? = null,
    val userText: String = "",
    val assistantText: String = ""
)

data class VisionAnalysisResult(
    val id: String,
    val timestamp: String,
    val source: String,
    val question: String,
    val descriptionHi: String,
    val descriptionEn: String,
    val detectedObjects: List<String>,
    val detectedText: String,
    val dominantColors: List<String>,
    val sceneChange: String
)

data class ScreenAnalysisResult(
    val id: String,
    val timestamp: String,
    val question: String,
    val descriptionHi: String,
    val descriptionEn: String,
    val uiElements: List<String>,
    val extractedText: String,
    val nextActionTip: String
)

data class MediaEditParams(
    val brightness: Float = 100f,
    val contrast: Float = 100f,
    val saturate: Float = 105f,
    val sepia: Float = 0f,
    val bgReplaceHex: String = "#0F172A",
    val removeDarkBg: Boolean = false,
    val captionText: String = "ZYVRA X · Bhaiya Lal Pal"
)

data class MediaStudioAsset(
    val id: String,
    val kind: String,
    val title: String,
    val mimeType: String,
    val svgCode: String? = null,
    val createdAt: String
)

data class PerformanceStats(
    val brainCalls: Int = 0,
    val avgBrainLatencyMs: Long = 0L,
    val lastBrainLatencyMs: Long = 0L,
    val totalTasks: Int = 0,
    val completedTasks: Int = 0,
    val failedTasks: Int = 0
)

data class DiagnosticCheckResult(
    val name: String,
    val passed: Boolean,
    val detail: String
)

data class DiagnosticReport(
    val ranAt: String,
    val passedCount: Int,
    val totalCount: Int,
    val checks: List<DiagnosticCheckResult>
)

data class TaskCompletionBanner(
    val id: String,
    val titleHi: String,
    val titleEn: String,
    val detail: String,
    val deliverableTab: WorkspaceTab? = null
)

data class FriendlyErrorBanner(
    val id: String,
    val titleHi: String,
    val titleEn: String,
    val suggestion: String,
    val canRetry: Boolean = true
)

enum class WorkspaceTab(val label: String) {
    LIVE("Voice"),
    VISION("Vision"),
    STUDIO("Studio"),
    DELIVERABLE("Build"),
    MODULES("18 Modules"),
    DATA("Data"),
    GUARD("Guard")
}
