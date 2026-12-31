package com.zyvrax.assistant.modules

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.AlarmClock
import android.provider.MediaStore
import android.provider.Settings
import com.zyvrax.assistant.model.Deliverable
import com.zyvrax.assistant.model.IntentType
import com.zyvrax.assistant.model.SecurityAssessment
import java.time.Instant

object SecurityClassifier {
    private val SENSITIVE_KEYWORDS = listOf(
        "whatsapp", "call", "कॉल", "फोन", "sms", "message", "send message",
        "send sms", "send email", "email", "ईमेल", "मैसेज", "delete",
        "delete file", "remove file", "फाइल डिलीट", "हटाओ", "डिलीट",
        "settings", "change setting", "सेटिंग", "clear data", "reset",
        "wifi", "bluetooth", "camera app", "open app", "ऐप खोलो", "खोलो",
        "alarm", "अलार्म", "payment", "upi", "bank", "pay", "purchase",
        "buy", "order", "checkout", "खरीद", "पेमेंट"
    )

    fun assessCommand(command: String, intentType: IntentType? = null): SecurityAssessment {
        val normalized = command.lowercase()
        val matched = SENSITIVE_KEYWORDS.firstOrNull { normalized.contains(it) }
        if (intentType == IntentType.MOBILE_CONTROL || matched != null) {
            val targetApp = detectTargetApp(normalized)
            return SecurityAssessment(
                level = "sensitive",
                requiresApproval = true,
                targetApp = targetApp,
                actionLabel = if (targetApp != null) "Control $targetApp" else "Mobile / Sensitive Action",
                reasonHi = "${targetApp ?: "संवेदनशील कार्य"} चलाने से पहले आपकी सुरक्षा अनुमति आवश्यक है।",
                reasonEn = "Explicit user permission is required before executing ${targetApp ?: "this sensitive action"}."
            )
        }
        return SecurityAssessment(
            level = "safe",
            requiresApproval = false,
            actionLabel = "Standard AI Execution",
            reasonHi = "यह कार्य सुरक्षित है और चलाया जा सकता है।",
            reasonEn = "This operation is safe to execute."
        )
    }

    fun detectTargetApp(normalized: String): String? = when {
        "whatsapp" in normalized -> "WhatsApp"
        "call" in normalized || "कॉल" in normalized || "फोन" in normalized -> "Phone Dialer"
        "youtube" in normalized -> "YouTube"
        "maps" in normalized || "मैप" in normalized -> "Google Maps"
        "camera" in normalized || "कैमरा" in normalized -> "Camera"
        "alarm" in normalized || "अलार्म" in normalized -> "Clock / Alarm"
        "delete" in normalized || "डिलीट" in normalized || "हटाओ" in normalized -> "File Deletion"
        listOf("purchase", "buy", "order", "checkout", "payment", "upi", "bank", "pay", "खरीद", "पेमेंट").any { it in normalized } -> "Purchase / Payment"
        listOf("settings", "सेटिंग", "wifi", "bluetooth", "clear data", "reset").any { it in normalized } -> "System Settings"
        listOf("sms", "message", "email", "ईमेल", "मैसेज").any { it in normalized } -> "Messages / Email"
        else -> null
    }
}

class MobileControlEngine(private val context: Context) {
    fun executeApproved(
        appTarget: String?,
        actionDescription: String,
        approvedByUser: Boolean
    ): Deliverable.MobileControl {
        if (!approvedByUser) {
            throw SecurityException("Mobile Control execution denied: user permission is required.")
        }
        val target = appTarget ?: "Android System Intent"
        val launchStatus = launchAndroidIntent(target)
        return Deliverable.MobileControl(
            appTarget = target,
            actionDescription = actionDescription,
            launchStatus = launchStatus,
            executedAt = Instant.now().toString(),
            approvedByUser = true
        )
    }

    fun launchAndroidIntent(target: String): String {
        val intent: Intent = when (target) {
            "WhatsApp" -> {
                val pkgIntent = context.packageManager.getLaunchIntentForPackage("com.whatsapp")
                pkgIntent ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/"))
            }
            "Phone Dialer" -> Intent(Intent.ACTION_DIAL, Uri.parse("tel:"))
            "YouTube" -> {
                val ytIntent = context.packageManager.getLaunchIntentForPackage("com.google.android.youtube")
                ytIntent ?: Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/"))
            }
            "Google Maps" -> Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=Bahar+Ganj"))
            "Messages / Email", "Messages" -> Intent(Intent.ACTION_SENDTO, Uri.parse("smsto:"))
            "Camera" -> Intent(MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
            "Clock / Alarm" -> Intent(AlarmClock.ACTION_SHOW_ALARMS)
            "System Settings" -> Intent(Settings.ACTION_SETTINGS)
            else -> Intent(Settings.ACTION_SETTINGS)
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        return runCatching {
            context.startActivity(intent)
            "Launched native Android Intent for $target"
        }.getOrElse { err ->
            "Intent unavailable on device (${err.localizedMessage ?: "No handler"})"
        }
    }
}
