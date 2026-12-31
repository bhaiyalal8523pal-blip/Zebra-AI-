package com.zyvrax.assistant.data

import com.zyvrax.assistant.model.AndroidProjectFile
import com.zyvrax.assistant.model.AndroidScreenPreview
import com.zyvrax.assistant.model.BrainModelId
import com.zyvrax.assistant.model.BrainResult
import com.zyvrax.assistant.model.CodeReviewCheck
import com.zyvrax.assistant.model.CodeReviewReport
import com.zyvrax.assistant.model.ConversationMessage
import com.zyvrax.assistant.model.Deliverable
import com.zyvrax.assistant.model.IntentType
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.MemoryItem
import com.zyvrax.assistant.model.ScreenAnalysisResult
import com.zyvrax.assistant.model.SearchCitation
import com.zyvrax.assistant.model.StepStatus
import com.zyvrax.assistant.model.TaskPlan
import com.zyvrax.assistant.model.TaskStep
import com.zyvrax.assistant.model.VisionAnalysisResult
import com.zyvrax.assistant.model.WebsiteTemplateId
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.time.Instant
import java.util.concurrent.TimeUnit

data class SimpleHindiError(
    val titleHi: String,
    val detailHi: String,
    val suggestionHi: String
)

data class BackendHealthInfo(
    val ok: Boolean,
    val apiKeyConfigured: Boolean,
    val message: String,
    val latencyMs: Long
)

class ZyvraRepository(private val localStore: ZyvraLocalStore) {
    private val jsonMediaType = "application/json; charset=utf-8".toMediaType()

    val client: OkHttpClient = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(38, TimeUnit.SECONDS)
        .writeTimeout(25, TimeUnit.SECONDS)
        .build()

    private fun baseUrl(): String = localStore.getBackendUrl().trimEnd('/')

    private suspend fun getJson(path: String): JSONObject = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${baseUrl()}$path")
            .get()
            .build()
        client.newCall(req).execute().use { res ->
            val raw = res.body?.string().orEmpty()
            val json = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
            if (!res.isSuccessful) {
                throw IllegalStateException(json.optString("error").ifBlank { "HTTP ${res.code}" })
            }
            json
        }
    }

    private suspend fun postJson(path: String, body: JSONObject): JSONObject = withContext(Dispatchers.IO) {
        val req = Request.Builder()
            .url("${baseUrl()}$path")
            .post(body.toString().toRequestBody(jsonMediaType))
            .build()
        client.newCall(req).execute().use { res ->
            val raw = res.body?.string().orEmpty()
            val json = runCatching { JSONObject(raw) }.getOrElse { JSONObject() }
            if (!res.isSuccessful) {
                throw IllegalStateException(json.optString("error").ifBlank { "HTTP ${res.code}" })
            }
            json
        }
    }

    suspend fun checkHealth(): BackendHealthInfo {
        val t0 = System.currentTimeMillis()
        return runCatching {
            val json = getJson("/api/zyvra/health")
            val dt = System.currentTimeMillis() - t0
            val configured = json.optBoolean("apiKeyConfigured", false)
            BackendHealthInfo(
                ok = configured,
                apiKeyConfigured = configured,
                message = if (configured) "Backend online · Gemini Key configured (${dt}ms)" else "Backend reachable · GEMINI_API_KEY missing on server",
                latencyMs = dt
            )
        }.getOrElse { err ->
            val dt = System.currentTimeMillis() - t0
            BackendHealthInfo(
                ok = false,
                apiKeyConfigured = false,
                message = err.message ?: "Server unreachable",
                latencyMs = dt
            )
        }
    }

    suspend fun testConnection(): BackendHealthInfo {
        val t0 = System.currentTimeMillis()
        return runCatching {
            val json = getJson("/api/zyvra/test-connection")
            val dt = json.optLong("latencyMs", System.currentTimeMillis() - t0)
            val ok = json.optBoolean("ok", false)
            BackendHealthInfo(
                ok = ok,
                apiKeyConfigured = ok,
                message = if (ok) "Gemini Live API OK (${json.optString("model")} · ${dt}ms)" else json.optString("error", "Test failed"),
                latencyMs = dt
            )
        }.getOrElse { err ->
            val dt = System.currentTimeMillis() - t0
            BackendHealthInfo(
                ok = false,
                apiKeyConfigured = false,
                message = err.message ?: "Connection failed",
                latencyMs = dt
            )
        }
    }

    suspend fun think(
        prompt: String,
        memories: List<MemoryItem>,
        history: List<ConversationMessage>,
        languageMode: LanguageMode,
        model: BrainModelId
    ): BrainResult {
        val t0 = System.currentTimeMillis()
        val payload = JSONObject().apply {
            put("prompt", prompt)
            put("languageMode", languageMode.wireValue)
            put("model", model.wireId)
            put("memories", JSONArray().apply {
                memories.forEach { m ->
                    put(JSONObject().apply {
                        put("key", m.key)
                        put("value", m.value)
                    })
                }
            })
            put("history", JSONArray().apply {
                history.takeLast(6).forEach { msg ->
                    put(JSONObject().apply {
                        put("role", msg.role)
                        put("text", "${msg.textHi} ${msg.textEn.orEmpty()}".trim())
                    })
                }
            })
        }

        val res = postJson("/api/zyvra/brain", payload)
        val dt = res.optLong("latencyMs", System.currentTimeMillis() - t0)
        return BrainResult(
            intentType = IntentType.fromWire(res.optString("intentType")),
            replyHindi = res.optString("replyHindi", "ठीक है भैया लाल जी!"),
            replyEnglish = res.optString("replyEnglish", "Understood!"),
            actionQuery = res.optString("actionQuery", prompt),
            clarificationQuestion = res.optString("clarificationQuestion").takeIf { it.isNotBlank() },
            mobileAppTarget = res.optString("mobileAppTarget").takeIf { it.isNotBlank() },
            mobileActionDescription = res.optString("mobileActionDescription").takeIf { it.isNotBlank() },
            memoryKey = res.optString("memoryKey").takeIf { it.isNotBlank() },
            memoryValue = res.optString("memoryValue").takeIf { it.isNotBlank() },
            latencyMs = dt
        )
    }

    suspend fun createPlan(goal: String, intentType: IntentType): TaskPlan {
        val remote = runCatching {
            val res = postJson(
                "/api/zyvra/plan",
                JSONObject().apply {
                    put("goal", goal)
                    put("intentType", intentType.wireValue)
                }
            )
            val arr = res.optJSONArray("steps")
            if (arr != null && arr.length() > 0) {
                val steps = buildList {
                    for (i in 0 until arr.length()) {
                        val s = arr.getJSONObject(i)
                        add(
                            TaskStep(
                                id = s.optString("id", "step-${i + 1}"),
                                titleHi = s.optString("titleHi"),
                                titleEn = s.optString("titleEn"),
                                moduleName = s.optString("moduleName", "AI Agent"),
                                toolName = s.optString("toolName", "execute"),
                                requiresApproval = s.optBoolean("requiresApproval", false),
                                status = StepStatus.PENDING
                            )
                        )
                    }
                }
                TaskPlan(res.optString("planTitle", "Autonomous Plan"), steps)
            } else {
                null
            }
        }.getOrNull()

        return remote ?: buildDeterministicPlan(goal, intentType)
    }

    private fun buildDeterministicPlan(goal: String, intentType: IntentType): TaskPlan = when (intentType) {
        IntentType.BUILD_WEBSITE -> TaskPlan(
            "Website Builder Plan",
            listOf(
                TaskStep("step-1", "निर्देश और ज़रूरतों को समझना", "Analyze website requirements", "AI Brain Module", "analyze_intent", false),
                TaskStep("step-2", "आधुनिक HTML/CSS/JS वेबसाइट कोड बनाना", "Generate responsive HTML5 deliverable", "Website Builder Module", "build_website", false),
                TaskStep("step-3", "लाइव प्रीव्यू और हिंदी आवाज में जानकारी देना", "Deliver WebView preview & TTS confirmation", "Text To Speech Module", "speak_summary", false)
            )
        )
        IntentType.BUILD_ANDROID -> TaskPlan(
            "Android App Builder Plan",
            listOf(
                TaskStep("step-1", "Kotlin और Compose संरचना डिजाइन करना", "Design Jetpack Compose screen structure", "AI Brain Module", "analyze_intent", false),
                TaskStep("step-2", "Android प्रोजेक्ट फाइलें तैयार करना", "Generate Kotlin & Gradle project files", "Android App Builder Module", "build_android_app", false),
                TaskStep("step-3", "कोड समीक्षा और इतिहास में सहेजना", "Run static check & save history", "History System Module", "record_history", false)
            )
        )
        IntentType.WEB_SEARCH -> TaskPlan(
            "Grounded Web Search Plan",
            listOf(
                TaskStep("step-1", "खोज प्रश्न तैयार करना", "Formulate grounded search query", "AI Brain Module", "analyze_intent", false),
                TaskStep("step-2", "इंटरनेट से लाइव जानकारी खोजना", "Search live web with Google Grounding", "Web Search Module", "web_search", false),
                TaskStep("step-3", "सारांश और स्रोत सुनाना", "Deliver cited summary & voice output", "Text To Speech Module", "speak_summary", false)
            )
        )
        IntentType.MOBILE_CONTROL -> TaskPlan(
            "Protected Mobile Control Plan",
            listOf(
                TaskStep("step-1", "मोबाइल कमांड की सुरक्षा जांच", "Security policy & risk inspection", "Security System Module", "security_check", true),
                TaskStep("step-2", "अनुमति मिलने पर Android Intent चलाना", "Launch approved native Android Intent", "Mobile Control Module", "mobile_control", true),
                TaskStep("step-3", "इतिहास में रिकॉर्ड जोड़ना", "Log action result to History", "History System Module", "record_history", false)
            )
        )
        else -> TaskPlan(
            "Assistant Execution Plan",
            listOf(
                TaskStep("step-1", "निर्देश समझना: ${goal.take(40)}", "Analyze instruction with AI Brain", "AI Brain Module", "analyze_intent", false),
                TaskStep("step-2", "उत्तर तैयार कर हिंदी आवाज में सुनाना", "Deliver bilingual answer & voice output", "Text To Speech Module", "speak_summary", false)
            )
        )
    }

    suspend fun searchWeb(query: String): Deliverable.Search {
        val res = postJson("/api/zyvra/search", JSONObject().apply { put("query", query) })
        val arr = res.optJSONArray("citations") ?: JSONArray()
        val citations = buildList {
            for (i in 0 until arr.length()) {
                val c = arr.getJSONObject(i)
                add(SearchCitation(c.optString("title", "Source"), c.optString("uri")))
            }
        }
        return Deliverable.Search(
            query = query,
            summary = res.optString("summary", "No search summary returned."),
            citations = citations,
            createdAt = Instant.now().toString()
        )
    }

    suspend fun readUrl(url: String, question: String? = null): Deliverable.UrlRead {
        val res = postJson("/api/zyvra/read-url", JSONObject().apply {
            put("url", url)
            if (!question.isNullOrBlank()) put("question", question)
        })
        return Deliverable.UrlRead(
            url = res.optString("url", url),
            summary = res.optString("summary", "Unable to summarize URL."),
            createdAt = Instant.now().toString()
        )
    }

    suspend fun buildWebsite(
        specification: String,
        templateType: WebsiteTemplateId,
        embeddedImageDataUrl: String?
    ): Deliverable.Website {
        val res = postJson("/api/zyvra/build-website", JSONObject().apply {
            put("specification", specification)
            put("templateType", templateType.wireId)
            if (!embeddedImageDataUrl.isNullOrBlank()) {
                put("embeddedImageDataUrl", embeddedImageDataUrl)
            }
        })
        val html = res.optString("htmlCode", "<!doctype html><html><body><h1>Empty</h1></body></html>")
        return Deliverable.Website(
            title = res.optString("title", "ZYVRA X Website"),
            templateType = templateType,
            summaryHi = res.optString("summaryHi", "वेबसाइट तैयार हो गई है।"),
            summaryEn = res.optString("summaryEn", "Website generated successfully."),
            htmlCode = html,
            review = reviewWebsiteCode(html),
            createdAt = Instant.now().toString()
        )
    }

    suspend fun buildAndroidApp(specification: String): Deliverable.AndroidApp {
        val res = postJson("/api/zyvra/build-android", JSONObject().apply {
            put("specification", specification)
        })
        val filesArr = res.optJSONArray("files") ?: JSONArray()
        val files = buildList {
            for (i in 0 until filesArr.length()) {
                val f = filesArr.getJSONObject(i)
                add(AndroidProjectFile(f.optString("path"), f.optString("language", "kotlin"), f.optString("content")))
            }
        }
        val spObj = res.optJSONObject("screenPreview")
        val preview = if (spObj != null) {
            val cardsArr = spObj.optJSONArray("cards") ?: JSONArray()
            val cards = buildList {
                for (i in 0 until cardsArr.length()) add(cardsArr.optString(i))
            }
            AndroidScreenPreview(
                title = spObj.optString("title", "Android Screen"),
                subtitle = spObj.optString("subtitle", ""),
                primaryColor = spObj.optString("primaryColor", "#8B5CF6"),
                cards = cards,
                actionLabel = spObj.optString("actionLabel", "Launch")
            )
        } else null

        val appName = res.optString("appName", "ZyvraAndroidApp")
        return Deliverable.AndroidApp(
            appName = appName,
            packageName = res.optString("packageName", "com.zyvrax.generated"),
            summaryHi = res.optString("summaryHi", "Android Kotlin प्रोजेक्ट तैयार हो गया है।"),
            summaryEn = res.optString("summaryEn", "Android Jetpack Compose project generated."),
            files = files,
            screenPreview = preview,
            review = reviewAndroidProject(files),
            createdAt = Instant.now().toString()
        )
    }

    suspend fun analyzeVisionFrame(
        imageBase64DataUrl: String,
        question: String,
        previousSummary: String,
        source: String
    ): VisionAnalysisResult {
        val res = postJson("/api/zyvra/vision", JSONObject().apply {
            put("imageBase64", imageBase64DataUrl)
            put("question", question)
            put("previousSummary", previousSummary)
        })
        val objs = res.optJSONArray("detectedObjects") ?: JSONArray()
        val colors = res.optJSONArray("dominantColors") ?: JSONArray()
        return VisionAnalysisResult(
            id = "vis-${System.currentTimeMillis()}",
            timestamp = Instant.now().toString(),
            source = source,
            question = question,
            descriptionHi = res.optString("descriptionHi"),
            descriptionEn = res.optString("descriptionEn"),
            detectedObjects = List(objs.length()) { objs.optString(it) },
            detectedText = res.optString("detectedText"),
            dominantColors = List(colors.length()) { colors.optString(it) },
            sceneChange = res.optString("sceneChange", "Frame analyzed")
        )
    }

    suspend fun analyzeScreen(imageBase64DataUrl: String, question: String): ScreenAnalysisResult {
        val res = postJson("/api/zyvra/screen-ai", JSONObject().apply {
            put("imageBase64", imageBase64DataUrl)
            put("question", question)
        })
        val els = res.optJSONArray("uiElements") ?: JSONArray()
        return ScreenAnalysisResult(
            id = "scr-${System.currentTimeMillis()}",
            timestamp = Instant.now().toString(),
            question = question,
            descriptionHi = res.optString("descriptionHi"),
            descriptionEn = res.optString("descriptionEn"),
            uiElements = List(els.length()) { els.optString(it) },
            extractedText = res.optString("extractedText"),
            nextActionTip = res.optString("nextActionTip")
        )
    }

    suspend fun generateMediaArt(prompt: String, style: String): Pair<String, String> {
        val res = postJson("/api/zyvra/media-art", JSONObject().apply {
            put("prompt", prompt)
            put("style", style)
        })
        return res.optString("title", "AI Vector Poster") to res.optString("svgCode", "")
    }

    suspend fun transcribeAudio(audioBase64: String, mimeType: String): String {
        val res = postJson("/api/zyvra/transcribe", JSONObject().apply {
            put("audioBase64", audioBase64)
            put("mimeType", mimeType)
        })
        return res.optString("transcript")
    }

    suspend fun synthesizeTts(
        text: String,
        voiceName: String,
        languageMode: LanguageMode,
        speed: Float
    ): String? = runCatching {
        val res = postJson("/api/zyvra/tts", JSONObject().apply {
            put("text", text.take(900))
            put("voiceName", voiceName)
            put("languageMode", languageMode.wireValue)
            put("speed", speed.toDouble())
        })
        res.optString("audioBase64").takeIf { it.isNotBlank() }
    }.getOrNull()

    fun openLiveVoiceSocket(
        voiceName: String,
        languageMode: LanguageMode,
        listener: WebSocketListener
    ): WebSocket {
        val rawBase = baseUrl()
        val wsBase = when {
            rawBase.startsWith("https://") -> rawBase.replaceFirst("https://", "wss://")
            rawBase.startsWith("http://") -> rawBase.replaceFirst("http://", "ws://")
            else -> "wss://$rawBase"
        }
        val qVoice = URLEncoder.encode(voiceName, "UTF-8")
        val qLang = URLEncoder.encode(languageMode.wireValue, "UTF-8")
        val req = Request.Builder()
            .url("$wsBase/ws/live?voice=$qVoice&lang=$qLang")
            .build()
        return client.newWebSocket(req, listener)
    }

    fun explainErrorInSimpleHindi(rawError: String): SimpleHindiError {
        val lower = rawError.trim().lowercase()
        return when {
            "429" in lower || "quota" in lower || "rate limit" in lower -> SimpleHindiError(
                "AI की उपयोग सीमा कुछ समय के लिए पूरी हो गई है",
                "बहुत सारे अनुरोध जाने के कारण Gemini API ने अभी अस्थायी रोक लगाई है।",
                "10–20 सेकंड रुकें और Retry दबाएं।"
            )
            "503" in lower || "overload" in lower || "unavailable" in lower -> SimpleHindiError(
                "AI सर्वर अभी व्यस्त है",
                "सर्वर पर अधिक ट्रैफिक है।",
                "थोड़ी देर बाद दोबारा Retry करें।"
            )
            "api_key" in lower || "api key" in lower || "401" in lower || "403" in lower -> SimpleHindiError(
                "Gemini API Key सर्वर पर सेट नहीं है",
                "सर्वर बैकएंड पर मान्य GEMINI_API_KEY नहीं मिली।",
                "Guard टैब में जाकर Backend URL और Test Gemini API Connection जांचें।"
            )
            "timeout" in lower || "timed out" in lower -> SimpleHindiError(
                "जवाब आने में बहुत समय लग गया",
                "इंटरनेट धीमा है या कार्य समय सीमा पार कर गया।",
                "इंटरनेट जांचें और छोटा निर्देश देकर Retry करें।"
            )
            "connect" in lower || "failed to connect" in lower || "unknownhost" in lower -> SimpleHindiError(
                "बैकएंड सर्वर से संपर्क नहीं हो पाया",
                "Android ऐप अभी आपके ZYVRA X सर्वर URL से जुड़ नहीं पा रहा है।",
                "Guard टैब में सर्वर URL जांचें और टेस्ट कनेक्शन चलाएं।"
            )
            "camera" in lower -> SimpleHindiError(
                "कैमरा शुरू नहीं हो सका",
                "कैमरा अनुमति बंद है या हार्डवेयर व्यस्त है।",
                "ऐप को Camera Permission दें और Guard नीति चालू रखें।"
            )
            "microphone" in lower || "record_audio" in lower || "speech" in lower -> SimpleHindiError(
                "माइक्रोफोन अनुमति नहीं मिली",
                "आवाज सुनने के लिए RECORD_AUDIO अनुमति आवश्यक है।",
                "माइक अनुमति Allow करें या नीचे टेक्स्ट बॉक्स में लिखें।"
            )
            else -> SimpleHindiError(
                "कार्य पूरा करने में तकनीकी समस्या आई",
                rawError.ifBlank { "अज्ञात तकनीकी त्रुटि हुई।" },
                "सरल शब्दों में निर्देश लिखकर Retry दबाएं।"
            )
        }
    }

    fun reviewWebsiteCode(htmlCode: String): CodeReviewReport {
        val code = htmlCode
        val checks = mutableListOf<CodeReviewCheck>()
        val errors = mutableListOf<String>()
        val warnings = mutableListOf<String>()

        val hasRoot = Regex("<!doctype", RegexOption.IGNORE_CASE).containsMatchIn(code) &&
            Regex("<html[\\s>]", RegexOption.IGNORE_CASE).containsMatchIn(code) &&
            Regex("<body[\\s>]", RegexOption.IGNORE_CASE).containsMatchIn(code)
        checks += CodeReviewCheck(
            "HTML5 Document Structure",
            hasRoot && code.trim().length >= 40,
            if (hasRoot) "Valid DOCTYPE, <html>, and <body> present." else "Missing DOCTYPE/html/body."
        )
        if (!hasRoot || code.trim().length < 40) errors += "Missing HTML5 root structure."

        val hasViewport = Regex("<meta[^>]+name=[\"']viewport[\"']", RegexOption.IGNORE_CASE).containsMatchIn(code)
        checks += CodeReviewCheck(
            "Mobile Responsive Viewport",
            hasViewport,
            if (hasViewport) "Viewport meta tag configured." else "Missing mobile viewport meta tag."
        )
        if (!hasViewport) warnings += "Add <meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">."

        val openScripts = Regex("<script\\b", RegexOption.IGNORE_CASE).findAll(code).count()
        val closeScripts = Regex("</script>", RegexOption.IGNORE_CASE).findAll(code).count()
        val balanced = openScripts == closeScripts
        checks += CodeReviewCheck(
            "Balanced <script> Tags",
            balanced,
            if (balanced) "$openScripts script tag(s) closed." else "Mismatch $openScripts/$closeScripts"
        )
        if (!balanced) errors += "Unclosed <script> tag."

        return CodeReviewReport(
            passed = errors.isEmpty(),
            checkedAt = Instant.now().toString(),
            summaryHi = if (errors.isEmpty()) "कोड जांच सफल (${checks.count { it.passed }}/${checks.size})" else "${errors.size} त्रुटि मिली",
            summaryEn = if (errors.isEmpty()) "Website code check passed." else "${errors.size} error(s) found.",
            checks = checks,
            errors = errors,
            warnings = warnings,
            requiredApisOrServices = listOf("Runs directly inside Android WebView or any mobile browser.")
        )
    }

    fun reviewAndroidProject(files: List<AndroidProjectFile>): CodeReviewReport {
        val paths = files.map { it.path.lowercase() }
        val hasMain = paths.any { it.endsWith("mainactivity.kt") }
        val hasManifest = paths.any { it.endsWith("androidmanifest.xml") }
        val hasGradle = paths.any { it.contains("build.gradle") }
        val combined = files.joinToString("\n") { it.content }
        val hasCompose = combined.contains("@Composable") || combined.contains("setContent")

        val checks = listOf(
            CodeReviewCheck("Entry & Manifest", hasMain && hasManifest, if (hasMain && hasManifest) "MainActivity.kt & AndroidManifest.xml present" else "Missing MainActivity.kt or AndroidManifest.xml"),
            CodeReviewCheck("Gradle Script", hasGradle, if (hasGradle) "build.gradle script included" else "Missing build.gradle"),
            CodeReviewCheck("Compose UI Entry", hasCompose, if (hasCompose) "Compose @Composable detected" else "No @Composable entry found")
        )
        val errors = checks.filter { !it.passed && it.name == "Entry & Manifest" }.map { it.detail }
        val warnings = checks.filter { !it.passed && it.name != "Entry & Manifest" }.map { it.detail }

        return CodeReviewReport(
            passed = errors.isEmpty(),
            checkedAt = Instant.now().toString(),
            summaryHi = if (errors.isEmpty()) "Android प्रोजेक्ट जांच सफल" else "Android प्रोजेक्ट में त्रुटि मिली",
            summaryEn = if (errors.isEmpty()) "Android structure validated." else "Incomplete Android files.",
            checks = checks,
            errors = errors,
            warnings = warnings,
            requiredApisOrServices = listOf("Compile locally with Android Studio Ladybug+ & Android SDK 35.")
        )
    }
}
