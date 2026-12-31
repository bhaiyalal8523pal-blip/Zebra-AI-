package com.zyvrax.assistant.ui.screens

import android.annotation.SuppressLint
import android.webkit.WebView
import android.webkit.WebViewClient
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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Checkbox
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import com.zyvrax.assistant.data.ZyvraConstants
import com.zyvrax.assistant.model.Deliverable
import com.zyvrax.assistant.model.WebsiteTemplateId
import com.zyvrax.assistant.modules.MediaAndBitmapStudio
import com.zyvrax.assistant.ui.theme.ZyvraColors
import com.zyvrax.assistant.viewmodel.ZyvraAgentViewModel
import com.zyvrax.assistant.viewmodel.ZyvraUiState
import org.json.JSONArray
import org.json.JSONObject

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun MediaStudioTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    var artPrompt by remember { mutableStateOf("") }
    var selectedStyle by remember { mutableStateOf(ZyvraConstants.STUDIO_STYLES.first()) }
    val imagePicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.loadStudioBitmapFromUri(uri)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        ZyvraSectionCard {
            Text("Image & Media Studio", color = ZyvraColors.NeonRose, fontSize = 13.sp, fontWeight = FontWeight.Bold)
            Text("AI Vector Poster Generator + ColorMatrix Bitmap Filters & PNG Export", color = ZyvraColors.TextMuted, fontSize = 11.sp)

            OutlinedTextField(
                value = artPrompt,
                onValueChange = { artPrompt = it },
                placeholder = { Text("Artwork prompt (e.g. Bahar Ganj AI Crown)", fontSize = 11.sp) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ZyvraConstants.STUDIO_STYLES.forEach { st ->
                    val sel = selectedStyle == st
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(8.dp))
                            .clickable { selectedStyle = st }
                            .padding(horizontal = 8.dp, vertical = 5.dp)
                    ) {
                        Text(st, color = Color.White, fontSize = 10.sp)
                    }
                }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        val p = artPrompt.ifBlank { "ZYVRA X Futuristic Autonomous AI Neon Crown" }
                        vm.generateStudioArt(p, selectedStyle)
                    },
                    enabled = !state.studioGenerating,
                    colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.NeonRose),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(if (state.studioGenerating) "Generating..." else "✨ Generate AI Art", fontSize = 11.sp)
                }
                OutlinedButton(onClick = { imagePicker.launch("image/*") }, modifier = Modifier.weight(1f)) {
                    Text("📁 Upload Photo", fontSize = 11.sp)
                }
            }

            if (state.studioError.isNotBlank()) {
                Text(state.studioError, color = ZyvraColors.NeonRose, fontSize = 11.sp)
            }
        }

        ZyvraSectionCard {
            if (state.studioEditedBitmap != null) {
                Image(
                    bitmap = state.studioEditedBitmap.asImageBitmap(),
                    contentDescription = "Edited bitmap preview",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(10.dp))
                )
            } else if (!state.studioSvgCode.isNullOrBlank()) {
                AndroidView(
                    factory = { ctx ->
                        WebView(ctx).apply {
                            settings.javaScriptEnabled = false
                            setBackgroundColor(android.graphics.Color.parseColor("#040612"))
                        }
                    },
                    update = { webView ->
                        val html = "<html><body style='margin:0;background:#040612;display:flex;justify-content:center;align-items:center;'>${state.studioSvgCode}</body></html>"
                        webView.loadDataWithBaseURL(null, html, "text/html", "utf-8", null)
                    },
                    modifier = Modifier.fillMaxWidth().height(190.dp).clip(RoundedCornerShape(10.dp))
                )
            } else {
                Text("Generate AI SVG Art or upload a photo to edit with Bitmap ColorMatrix filters.", color = ZyvraColors.TextMuted, fontSize = 12.sp)
            }

            val ep = state.studioEditParams
            Text("Brightness: ${ep.brightness.toInt()}%", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(value = ep.brightness, onValueChange = { v -> vm.updateStudioEditParams { it.copy(brightness = v) } }, valueRange = 50f..150f)

            Text("Contrast: ${ep.contrast.toInt()}%", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(value = ep.contrast, onValueChange = { v -> vm.updateStudioEditParams { it.copy(contrast = v) } }, valueRange = 50f..150f)

            Text("Saturation: ${ep.saturate.toInt()}%", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(value = ep.saturate, onValueChange = { v -> vm.updateStudioEditParams { it.copy(saturate = v) } }, valueRange = 0f..200f)

            Text("Sepia: ${ep.sepia.toInt()}%", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            Slider(value = ep.sepia, onValueChange = { v -> vm.updateStudioEditParams { it.copy(sepia = v) } }, valueRange = 0f..100f)

            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(
                    checked = ep.removeDarkBg,
                    onCheckedChange = { chk -> vm.updateStudioEditParams { it.copy(removeDarkBg = chk) } }
                )
                Text("Replace Dark Backdrop (#0F172A)", color = ZyvraColors.TextPrimary, fontSize = 12.sp)
            }

            OutlinedTextField(
                value = ep.captionText,
                onValueChange = { txt -> vm.updateStudioEditParams { it.copy(captionText = txt) } },
                label = { Text("Caption / Voiceover", fontSize = 11.sp) },
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                OutlinedButton(
                    onClick = { vm.renderStudioExport(1, true) },
                    enabled = state.studioSourceBitmap != null,
                    modifier = Modifier.weight(1f)
                ) { Text("Crop 1:1", fontSize = 11.sp) }

                OutlinedButton(
                    onClick = { vm.renderStudioExport(2, false) },
                    enabled = state.studioSourceBitmap != null,
                    modifier = Modifier.weight(1f)
                ) { Text("2x Upscale", fontSize = 11.sp) }

                OutlinedButton(
                    onClick = { vm.speakStudioCaption() },
                    modifier = Modifier.weight(1f)
                ) { Text("🔊 Caption", fontSize = 11.sp) }
            }

            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(
                    onClick = {
                        state.studioEditedBitmap?.let { bmp ->
                            MediaAndBitmapStudio.shareBitmapPng(context, "zyvra_studio_export.png", bmp)
                        }
                    },
                    enabled = state.studioEditedBitmap != null,
                    modifier = Modifier.weight(1f)
                ) { Text("Share PNG", fontSize = 11.sp) }

                OutlinedButton(
                    onClick = {
                        state.studioSvgCode?.let { svg ->
                            MediaAndBitmapStudio.shareTextFile(context, "zyvra_vector_art.svg", svg, "image/svg+xml")
                        }
                    },
                    enabled = !state.studioSvgCode.isNullOrBlank(),
                    modifier = Modifier.weight(1f)
                ) { Text("Share SVG", fontSize = 11.sp) }
            }
        }
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun DeliverableBuildTab(state: ZyvraUiState, vm: ZyvraAgentViewModel) {
    val context = LocalContext.current
    var selectedTemplate by remember { mutableStateOf(WebsiteTemplateId.PORTFOLIO) }
    var urlInput by remember { mutableStateOf("") }
    var showHtmlEditor by remember { mutableStateOf(false) }
    var htmlDraft by remember { mutableStateOf("") }
    var mobileFramePreview by remember { mutableStateOf(true) }
    var selectedAndroidFileIdx by remember { mutableIntStateOf(0) }

    val webImgPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) vm.setEmbeddedWebsiteImage(uri)
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .verticalScroll(rememberScrollState())
            .padding(12.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Quick Templates & URL Reader Bar
        ZyvraSectionCard {
            Text("Builders & URL Summarizer", color = ZyvraColors.NeonRose, fontSize = 12.sp, fontWeight = FontWeight.Bold)
            Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                WebsiteTemplateId.entries.filter { it != WebsiteTemplateId.CUSTOM }.forEach { tpl ->
                    val sel = selectedTemplate == tpl
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(if (sel) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                            .border(1.dp, ZyvraColors.BorderPurple, RoundedCornerShape(8.dp))
                            .clickable { selectedTemplate = tpl }
                            .padding(horizontal = 10.dp, vertical = 6.dp)
                    ) {
                        Text(tpl.label, color = Color.White, fontSize = 11.sp)
                    }
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick = { webImgPicker.launch("image/*") }, modifier = Modifier.weight(1f)) {
                    Text("🖼️ Embed Photo", fontSize = 11.sp)
                }
                Button(
                    onClick = {
                        vm.executeCommand(
                            "Create a ${selectedTemplate.label} website: ${selectedTemplate.promptHint}",
                            selectedTemplate
                        )
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = ZyvraColors.NeonRose),
                    modifier = Modifier.weight(1f)
                ) {
                    Text("Build Template", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = urlInput,
                    onValueChange = { urlInput = it },
                    placeholder = { Text("https://... URL to read", fontSize = 11.sp) },
                    singleLine = true,
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = {
                        if (urlInput.isNotBlank()) vm.executeCommand("Read and summarize this URL: ${urlInput.trim()}")
                    }
                ) { Text("Read", fontSize = 11.sp) }
            }
        }

        // Deliverable Output Viewer
        when (val d = state.latestDeliverable) {
            null -> ZyvraSectionCard {
                Text("अभी कोई Deliverable तैयार नहीं है।", color = ZyvraColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text("Use Website Templates above, Android App Builder, Web Search, URL Reader, or Mobile Control.", color = ZyvraColors.TextMuted, fontSize = 11.sp)
            }

            is Deliverable.Website -> {
                ZyvraSectionCard {
                    Text("🌐 ${d.title}", color = ZyvraColors.NeonRose, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                    Text("${d.summaryHi} — ${d.summaryEn}", color = ZyvraColors.TextMuted, fontSize = 11.sp)

                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(onClick = { mobileFramePreview = !mobileFramePreview }) {
                            Text(if (mobileFramePreview) "Phone View" else "Full Width", fontSize = 10.sp)
                        }
                        OutlinedButton(onClick = {
                            htmlDraft = d.htmlCode
                            showHtmlEditor = !showHtmlEditor
                        }) {
                            Text(if (showHtmlEditor) "Hide Code" else "✏️ Edit", fontSize = 10.sp)
                        }
                        OutlinedButton(onClick = { vm.runDeliverableReview() }) {
                            Text("🧪 Review", fontSize = 10.sp)
                        }
                        Button(onClick = {
                            MediaAndBitmapStudio.shareTextFile(context, "zyvra-website.html", d.htmlCode, "text/html")
                        }) { Text("Share HTML", fontSize = 10.sp) }
                    }

                    if (showHtmlEditor) {
                        OutlinedTextField(
                            value = htmlDraft,
                            onValueChange = { htmlDraft = it },
                            modifier = Modifier.fillMaxWidth().height(160.dp)
                        )
                        Button(onClick = { vm.updateWebsiteCode(htmlDraft) }) {
                            Text("Apply Live HTML", fontSize = 11.sp)
                        }
                    }

                    Box(
                        modifier = Modifier.fillMaxWidth(),
                        contentAlignment = Alignment.Center
                    ) {
                        AndroidView(
                            factory = { ctx ->
                                WebView(ctx).apply {
                                    settings.javaScriptEnabled = true
                                    webViewClient = WebViewClient()
                                }
                            },
                            update = { web -> web.loadDataWithBaseURL(null, d.htmlCode, "text/html", "utf-8", null) },
                            modifier = (if (mobileFramePreview) Modifier.width(320.dp) else Modifier.fillMaxWidth())
                                .height(320.dp)
                                .clip(RoundedCornerShape(12.dp))
                        )
                    }

                    d.review?.let { rev ->
                        Text("${rev.summaryHi} · ${rev.summaryEn}", color = if (rev.passed) ZyvraColors.MintGreen else ZyvraColors.NeonRose, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            is Deliverable.AndroidApp -> {
                ZyvraSectionCard {
                    Text("📱 ${d.appName} (${d.packageName})", color = ZyvraColors.SoftPurple, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                    Text("${d.summaryHi} — ${d.summaryEn}", color = ZyvraColors.TextMuted, fontSize = 11.sp)

                    d.screenPreview?.let { sp ->
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(16.dp))
                                .background(ZyvraColors.VoidBlack)
                                .border(2.dp, ZyvraColors.BorderPurple, RoundedCornerShape(16.dp))
                                .padding(10.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(sp.title, color = ZyvraColors.SoftPurple, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                            Text(sp.subtitle, color = ZyvraColors.TextMuted, fontSize = 11.sp)
                            sp.cards.forEach { cardText ->
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(ZyvraColors.CardSurface)
                                        .padding(8.dp)
                                ) {
                                    Text(cardText, color = ZyvraColors.TextPrimary, fontSize = 11.sp)
                                }
                            }
                        }
                    }

                    if (d.files.isNotEmpty()) {
                        val safeIdx = selectedAndroidFileIdx.coerceIn(0, d.files.lastIndex)
                        Row(modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            d.files.forEachIndexed { idx, file ->
                                Box(
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(8.dp))
                                        .background(if (idx == safeIdx) ZyvraColors.RoyalPurple else ZyvraColors.VoidBlack)
                                        .clickable { selectedAndroidFileIdx = idx }
                                        .padding(horizontal = 8.dp, vertical = 5.dp)
                                ) {
                                    Text(file.path.substringAfterLast('/'), color = Color.White, fontSize = 10.sp)
                                }
                            }
                        }
                        val activeFile = d.files[safeIdx]
                        Text(
                            text = "// ${activeFile.path}\n${activeFile.content}",
                            color = ZyvraColors.SoftPurple,
                            fontFamily = FontFamily.Monospace,
                            fontSize = 10.sp,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .background(ZyvraColors.VoidBlack)
                                .padding(10.dp)
                        )
                        Button(onClick = {
                            val json = JSONObject().apply {
                                put("appName", d.appName)
                                put("packageName", d.packageName)
                                put("files", JSONArray().apply {
                                    d.files.forEach { f ->
                                        put(JSONObject().put("path", f.path).put("content", f.content))
                                    }
                                })
                            }.toString(2)
                            MediaAndBitmapStudio.shareTextFile(context, "${d.appName.replace(" ", "_")}_bundle.json", json, "application/json")
                        }) {
                            Text("Share Project Bundle (.json)", fontSize = 11.sp)
                        }
                    }
                }
            }

            is Deliverable.Search -> {
                ZyvraSectionCard {
                    Text("🔍 Web Search: ${d.query}", color = ZyvraColors.NeonRose, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    Text(d.summary, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                    d.citations.forEach { cite ->
                        Text("↗ ${cite.title}: ${cite.uri}", color = ZyvraColors.SoftPurple, fontSize = 11.sp)
                    }
                }
            }

            is Deliverable.UrlRead -> {
                ZyvraSectionCard {
                    Text("🔗 URL Summary: ${d.url}", color = ZyvraColors.SoftPurple, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    Text(d.summary, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                }
            }

            is Deliverable.MobileControl -> {
                ZyvraSectionCard {
                    Text("📱 Mobile Control Approved: ${d.appTarget}", color = ZyvraColors.MintGreen, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                    Text(d.actionDescription, color = ZyvraColors.TextPrimary, fontSize = 12.sp)
                    Text(d.launchStatus, color = ZyvraColors.SoftPurple, fontSize = 11.sp)
                }
            }
        }
    }
}
