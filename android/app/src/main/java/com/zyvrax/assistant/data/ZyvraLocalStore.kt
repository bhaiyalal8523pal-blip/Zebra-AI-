package com.zyvrax.assistant.data

import android.content.Context
import com.zyvrax.assistant.BuildConfig
import com.zyvrax.assistant.model.BrainModelId
import com.zyvrax.assistant.model.HistoryEntry
import com.zyvrax.assistant.model.HistoryStatus
import com.zyvrax.assistant.model.IntentType
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.MemoryItem
import com.zyvrax.assistant.model.PermissionPolicyState
import com.zyvrax.assistant.model.VoiceSettings
import org.json.JSONArray
import org.json.JSONObject

class ZyvraLocalStore(context: Context) {
    private val prefs = context.getSharedPreferences("zyvra_x_store_v1", Context.MODE_PRIVATE)

    fun getBackendUrl(): String {
        val saved = prefs.getString(KEY_BACKEND_URL, null)?.trim()
        return if (!saved.isNullOrEmpty()) saved else BuildConfig.DEFAULT_BACKEND_URL
    }

    fun setBackendUrl(url: String) {
        prefs.edit().putString(KEY_BACKEND_URL, url.trim().trimEnd('/')).apply()
    }

    fun loadMemories(): List<MemoryItem> {
        val loaded = mutableListOf<MemoryItem>()
        val raw = prefs.getString(KEY_MEMORIES, null)
        if (!raw.isNullOrBlank()) {
            runCatching {
                val arr = JSONArray(raw)
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    loaded += MemoryItem(
                        id = obj.optString("id"),
                        key = obj.optString("key"),
                        value = obj.optString("value"),
                        category = obj.optString("category", "fact"),
                        pinned = obj.optBoolean("pinned", false),
                        updatedAt = obj.optString("updatedAt")
                    )
                }
            }
        }
        val existingIds = loaded.map { it.id }.toSet()
        val combined = mutableListOf<MemoryItem>()
        ZyvraConstants.SEED_MEMORIES.forEach { seed ->
            if (!existingIds.contains(seed.id)) {
                combined += seed
            }
        }
        combined += loaded
        saveMemories(combined)
        return combined
    }

    fun saveMemories(items: List<MemoryItem>) {
        val arr = JSONArray()
        items.forEach { m ->
            arr.put(
                JSONObject().apply {
                    put("id", m.id)
                    put("key", m.key)
                    put("value", m.value)
                    put("category", m.category)
                    put("pinned", m.pinned)
                    put("updatedAt", m.updatedAt)
                }
            )
        }
        prefs.edit().putString(KEY_MEMORIES, arr.toString()).apply()
    }

    fun loadHistory(): List<HistoryEntry> {
        val raw = prefs.getString(KEY_HISTORY, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.getJSONObject(i)
                    add(
                        HistoryEntry(
                            id = obj.optString("id"),
                            command = obj.optString("command"),
                            intentType = IntentType.fromWire(obj.optString("intentType")),
                            status = runCatching {
                                HistoryStatus.valueOf(obj.optString("status", "COMPLETED"))
                            }.getOrDefault(HistoryStatus.COMPLETED),
                            replyHi = obj.optString("replyHi"),
                            replyEn = obj.optString("replyEn"),
                            timestamp = obj.optString("timestamp"),
                            deliverableSummary = obj.optString("deliverableSummary").takeIf { it.isNotEmpty() }
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    fun saveHistory(entries: List<HistoryEntry>) {
        val arr = JSONArray()
        entries.take(80).forEach { e ->
            arr.put(
                JSONObject().apply {
                    put("id", e.id)
                    put("command", e.command)
                    put("intentType", e.intentType.wireValue)
                    put("status", e.status.name)
                    put("replyHi", e.replyHi)
                    put("replyEn", e.replyEn)
                    put("timestamp", e.timestamp)
                    if (e.deliverableSummary != null) put("deliverableSummary", e.deliverableSummary)
                }
            )
        }
        prefs.edit().putString(KEY_HISTORY, arr.toString()).apply()
    }

    fun loadPolicies(): PermissionPolicyState {
        val raw = prefs.getString(KEY_POLICIES, null) ?: return PermissionPolicyState()
        return runCatching {
            val obj = JSONObject(raw)
            PermissionPolicyState(
                microphone = obj.optBoolean("microphone", true),
                camera = obj.optBoolean("camera", true),
                screenCapture = obj.optBoolean("screenCapture", true),
                mobileControl = obj.optBoolean("mobileControl", true),
                clipboard = obj.optBoolean("clipboard", false)
            )
        }.getOrDefault(PermissionPolicyState())
    }

    fun savePolicies(state: PermissionPolicyState) {
        val obj = JSONObject().apply {
            put("microphone", state.microphone)
            put("camera", state.camera)
            put("screenCapture", state.screenCapture)
            put("mobileControl", state.mobileControl)
            put("clipboard", state.clipboard)
        }
        prefs.edit().putString(KEY_POLICIES, obj.toString()).apply()
    }

    fun loadVoiceSettings(): VoiceSettings {
        val raw = prefs.getString(KEY_VOICE, null) ?: return VoiceSettings()
        return runCatching {
            val obj = JSONObject(raw)
            VoiceSettings(
                gender = obj.optString("gender", "female"),
                voiceName = obj.optString("voiceName", "Kore"),
                speed = obj.optDouble("speed", 1.0).toFloat(),
                pitch = obj.optDouble("pitch", 1.0).toFloat(),
                volume = obj.optDouble("volume", 1.0).toFloat(),
                languageMode = LanguageMode.entries.firstOrNull {
                    it.wireValue == obj.optString("languageMode")
                } ?: LanguageMode.BILINGUAL,
                wakeWordEnabled = obj.optBoolean("wakeWordEnabled", false)
            )
        }.getOrDefault(VoiceSettings())
    }

    fun saveVoiceSettings(settings: VoiceSettings) {
        val obj = JSONObject().apply {
            put("gender", settings.gender)
            put("voiceName", settings.voiceName)
            put("speed", settings.speed.toDouble())
            put("pitch", settings.pitch.toDouble())
            put("volume", settings.volume.toDouble())
            put("languageMode", settings.languageMode.wireValue)
            put("wakeWordEnabled", settings.wakeWordEnabled)
        }
        prefs.edit().putString(KEY_VOICE, obj.toString()).apply()
    }

    fun loadBrainModel(): BrainModelId {
        val wire = prefs.getString(KEY_MODEL, BrainModelId.GEMINI_4_HYDROGEN.wireId)
        return BrainModelId.entries.firstOrNull { it.wireId == wire } ?: BrainModelId.GEMINI_4_HYDROGEN
    }

    fun saveBrainModel(model: BrainModelId) {
        prefs.edit().putString(KEY_MODEL, model.wireId).apply()
    }

    companion object {
        private const val KEY_BACKEND_URL = "backend_url"
        private const val KEY_MEMORIES = "memories_v1"
        private const val KEY_HISTORY = "history_v1"
        private const val KEY_POLICIES = "policies_v1"
        private const val KEY_VOICE = "voice_v1"
        private const val KEY_MODEL = "brain_model_v1"
    }
}
