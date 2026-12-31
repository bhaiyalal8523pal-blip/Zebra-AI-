package com.zyvrax.assistant.data

import com.zyvrax.assistant.model.MemoryItem
import com.zyvrax.assistant.model.ZyvraModuleId
import com.zyvrax.assistant.model.ZyvraModuleInfo

object ZyvraConstants {
    const val ASSISTANT_NAME = "ZYVRA X"
    const val CREATOR_NAME = "Bhaiya Lal Pal"
    const val CREATOR_NAME_HI = "भैया लाल पाल"
    const val CREATOR_LOCATION = "Bahar Ganj"
    const val CREATOR_LOCATION_HI = "बहार गंज"
    const val TAGLINE = "DON'T JUST TALK. UNDERSTAND, EXECUTE & DELIVER."
    const val GREETING_HI =
        "नमस्ते भैया लाल पाल जी! मैं ZYVRA X हूँ — बहार गंज से आपका Voice-First Autonomous Multimodal AI। बताइए, आज क्या काम पूरा करना है?"
    const val GREETING_EN =
        "Hello Bhaiya Lal Pal! I am ZYVRA X, your Voice-First Autonomous Multimodal AI from Bahar Ganj. Tell me what to understand, execute, and deliver today."

    val VOICE_STARTERS = listOf(
        "Namaste ZYVRA, apna parichay do",
        "Bhaiya Lal Pal ke liye AI Portfolio website banao",
        "Aaj ki top technology news Hindi mein batao"
    )

    val QUICK_COMMAND_PRESETS = listOf(
        "🌐 वेबसाइट बनाओ" to "भैया लाल पाल जी (बहार गंज) के लिए एक आधुनिक AI Portfolio Website बनाओ।",
        "📱 Android App बनाओ" to "एक Hindi Voice Task Manager Android App (Jetpack Compose) तैयार करो।",
        "🔍 Web Search" to "आज की ताज़ा AI और टेक्नोलॉजी खबरें खोजकर बताओ।",
        "👁️ Live Vision" to "लाइव कैमरा विज़न खोलो और सामने क्या दिख रहा है बताओ।",
        "🔒 Mobile Control" to "WhatsApp खोलो और पापा को कॉल करने के लिए तैयार करो।",
        "🧠 याद रखो" to "याद रखो कि मुझे सुबह 7 बजे की ताज़ा खबरें सुनना पसंद है।"
    )

    val STUDIO_STYLES = listOf(
        "futuristic cyber poster",
        "minimalist clean badge",
        "neon crimson purple emblem",
        "festive banner"
    )

    val INITIAL_CORE_MODULES: List<ZyvraModuleInfo> = listOf(
        ZyvraModuleInfo(
            ZyvraModuleId.AI_BRAIN, 1,
            "AI Brain & Intelligence Engine",
            "हिंदी, अंग्रेज़ी और हिंग्लिश समझकर तार्किक निर्णय और उत्तर तैयार करना।",
            "NLU, Hindi/English/Hinglish reasoning, intent detection & model switching."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.VOICE_RECOGNITION, 2,
            "Voice Recognition & Wake Word",
            "माइक से आवाज सुनना, वेक-वर्ड पहचानना और रियल-टाइम संवाद चलाना।",
            "Native mic capture, wake word detection (\"Hey ZYVRA\") & Live Voice WS."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.SPEECH_TO_TEXT, 3,
            "Speech-to-Text Engine",
            "बोली गई हिंदी/अंग्रेज़ी/हिंग्लिश आवाज को तुरंत टेक्स्ट में बदलना।",
            "Android SpeechRecognizer (hi-IN/en-IN) & Gemini 3.5 Transcribe."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.TEXT_TO_SPEECH, 4,
            "Text-to-Speech Voice Studio",
            "महिला/पुरुष आवाज, गति और पिच नियंत्रण के साथ प्राकृतिक हिंदी/अंग्रेज़ी आवाज।",
            "Gemini TTS AudioTrack playback with real-time RMS lip sync & Android TTS fallback."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.AI_AGENT, 5,
            "Autonomous AI Agent Core",
            "स्वयं काम शुरू, पॉज़, रीज़्यूम, रीट्राई और सुरक्षित स्टॉप नियंत्रण।",
            "Autonomous execution engine with Pause, Resume, Stop & Retry controls."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.TASK_PLANNER, 6,
            "Task Planner & Breakdown",
            "बड़े निर्देशों को सत्यापित चरणों में बाँटना और निगरानी करना।",
            "Multi-step goal decomposition, tool routing, & step monitoring."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.TOOL_CALLING, 7,
            "Tool Integration & API Center",
            "जरूरत के अनुसार वेब, बिल्डर, विज़न और मीडिया टूल्स को जोड़ना।",
            "Validated tool registry, API health tests, & multi-tool dispatch."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.WEB_SEARCH, 8,
            "Web Search & URL Reader",
            "लाइव इंटरनेट खोज, प्रमाणित लिंक और वेबपेज सारांश।",
            "Google Search grounding, live citations, & URL content summarization."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.WEBSITE_BUILDER, 9,
            "Website Building System",
            "टेम्पलेट्स, इमेज अपलोड, लाइव कोड एडिटर और रेस्पॉन्सिव WebView प्रीव्यू।",
            "Templates, embedded photo, WebView live preview, code edit & share export."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.ANDROID_BUILDER, 10,
            "Android App Builder",
            "Kotlin + Jetpack Compose स्क्रीन, प्रीव्यू, थीम और प्रोजेक्ट एक्सपोर्ट।",
            "Jetpack Compose UI, Android phone preview, Gradle config & JSON export."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.MOBILE_CONTROL, 11,
            "Mobile Control & Automation",
            "अनुमति मिलने पर Android Intents (WhatsApp, Dialer, Maps, Settings) चलाना।",
            "Permission-gated Android Intents, automation logs & stop control."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.LIVE_VISION, 12,
            "Live Camera & Continuous Vision",
            "CameraX फ्रंट/रियर कैमरा, ज़ूम, टॉर्च, OCR और ऑब्जेक्ट पहचान।",
            "CameraX frame-only vision, zoom/torch, continuous tracking & visual Q&A."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.SCREEN_AI, 13,
            "Live Screen Sharing & Screen AI",
            "स्क्रीनशॉट अपलोड, टेक्स्ट/बटन पहचान और स्टेप-बाय-स्टेप नेविगेशन मदद।",
            "Screenshot picker, UI element detection, OCR & screen guidance."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.MEDIA_STUDIO, 14,
            "Image, Video & Media Studio",
            "AI वेक्टर आर्ट, Android Bitmap फ़िल्टर/क्रॉप/अपस्केल और PNG एक्सपोर्ट।",
            "AI SVG Vector Art, ColorMatrix Bitmap studio, TTS caption & PNG export."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.LIVE_PROGRESS, 15,
            "Live Progress & Diagnostics",
            "रियल-टाइम प्रोग्रेस बार, लॉग्स और मॉड्यूल-दर-मॉड्यूल सेल्फ टेस्ट।",
            "Live progress telemetry, execution logs & full diagnostic reporting."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.MEMORY_SYSTEM, 16,
            "Memory & Personalization",
            "निर्माता पहचान, पसंद, खोज, JSON बैकअप और रिस्टोर नियंत्रण।",
            "Long-term creator/user memory with SharedPreferences & JSON export/restore."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.SECURITY_SYSTEM, 17,
            "Security, Privacy & Permissions",
            "कैमरा/माइक/स्क्रीन इंडिकेटर, Android अनुमतियाँ और आपातकालीन स्टॉप।",
            "Permission guard, runtime Android permissions, activity logs & Emergency Stop."
        ),
        ZyvraModuleInfo(
            ZyvraModuleId.HISTORY_SYSTEM, 18,
            "History & Records Manager",
            "पूरे, अधूरे, रोके गए और असफल कार्यों का फ़िल्टर व एक्सपोर्ट रिकॉर्ड।",
            "Filterable persistent task records with re-run and JSON export."
        )
    )

    val SEED_MEMORIES: List<MemoryItem> = listOf(
        MemoryItem(
            id = "mem-creator",
            key = "Creator (निर्माता)",
            value = "Bhaiya Lal Pal (भैया लाल पाल)",
            category = "identity",
            pinned = true,
            updatedAt = "2026-12-12T00:00:00.000Z"
        ),
        MemoryItem(
            id = "mem-location",
            key = "Hometown (स्थान)",
            value = "Bahar Ganj (बहार गंज)",
            category = "identity",
            pinned = true,
            updatedAt = "2026-12-12T00:00:00.000Z"
        ),
        MemoryItem(
            id = "mem-language",
            key = "Language Support (भाषा)",
            value = "Hindi + English + Hinglish (Voice-First Multimodal)",
            category = "preference",
            pinned = true,
            updatedAt = "2026-12-12T00:00:00.000Z"
        )
    )
}
