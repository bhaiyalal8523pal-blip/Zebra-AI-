package com.zyvrax.assistant.modules

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaPlayer
import android.media.MediaRecorder
import android.media.PlaybackParams
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Base64
import androidx.core.content.ContextCompat
import com.zyvrax.assistant.data.ZyvraRepository
import com.zyvrax.assistant.model.LanguageMode
import com.zyvrax.assistant.model.VoiceSettings
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.Locale
import kotlin.math.min
import kotlin.math.sqrt

class VoiceAndAudioEngine(
    private val context: Context,
    private val repository: ZyvraRepository,
    private val scope: CoroutineScope
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val wakeWordRegex = Regex("""\b(?:hey\s+)?(?:zyvra|zayvra|zaivra|jivra)\b|ज़ायव्रा|जायव्रा""", RegexOption.IGNORE_CASE)

    private var speechRecognizer: SpeechRecognizer? = null
    private var wakeRecognizer: SpeechRecognizer? = null
    private var wakeListening = false

    private var mediaPlayer: MediaPlayer? = null
    private var amplitudeJob: Job? = null
    private var androidTts: TextToSpeech? = null
    private var ttsReady = false

    private var liveWebSocket: WebSocket? = null
    private var audioRecord: AudioRecord? = null
    private var audioTrack: AudioTrack? = null
    private var micStreamJob: Job? = null
    @Volatile
    private var liveRunning = false

    init {
        androidTts = TextToSpeech(context) { status ->
            ttsReady = status == TextToSpeech.SUCCESS
            if (ttsReady) {
                androidTts?.language = Locale("hi", "IN")
            }
        }
    }

    fun hasMicPermission(): Boolean =
        ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED

    fun startDictation(
        languageMode: LanguageMode,
        onInterim: (String) -> Unit,
        onFinal: (String) -> Unit,
        onAmplitude: (Float) -> Unit,
        onError: (String) -> Unit,
        onEnd: () -> Unit
    ) {
        if (!hasMicPermission()) {
            onError("माइक्रोफोन की अनुमति (RECORD_AUDIO) नहीं मिली।")
            onEnd()
            return
        }
        mainHandler.post {
            stopDictationInternal()
            if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                onError("इस डिवाइस पर Android SpeechRecognizer सेवा उपलब्ध नहीं है।")
                onEnd()
                return@post
            }
            val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
            speechRecognizer = recognizer
            var delivered = false
            recognizer.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) {
                    val norm = ((rmsdB + 2f) / 12f).coerceIn(0f, 1f)
                    onAmplitude(norm)
                }
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() {
                    onAmplitude(0f)
                }
                override fun onError(error: Int) {
                    onAmplitude(0f)
                    if (!delivered) {
                        delivered = true
                        val msg = when (error) {
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "माइक्रोफोन अनुमति नहीं मिली।"
                            SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "कोई स्पष्ट आवाज नहीं मिली — कृपया फिर से बोलें।"
                            else -> "Speech error code: $error"
                        }
                        onError(msg)
                        onEnd()
                    }
                }
                override fun onResults(results: Bundle?) {
                    onAmplitude(0f)
                    val matches = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = matches?.firstOrNull()?.trim().orEmpty()
                    if (!delivered) {
                        delivered = true
                        if (text.isNotEmpty()) onFinal(text)
                        onEnd()
                    }
                }
                override fun onPartialResults(partialResults: Bundle?) {
                    val text = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()?.trim().orEmpty()
                    if (text.isNotEmpty()) onInterim(text)
                }
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(
                    RecognizerIntent.EXTRA_LANGUAGE,
                    if (languageMode == LanguageMode.ENGLISH) "en-IN" else "hi-IN"
                )
                putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            }
            runCatching { recognizer.startListening(intent) }.onFailure { err ->
                onError("Mic start failed: ${err.message}")
                onEnd()
            }
        }
    }

    fun stopDictation() {
        mainHandler.post { stopDictationInternal() }
    }

    private fun stopDictationInternal() {
        runCatching { speechRecognizer?.stopListening() }
        runCatching { speechRecognizer?.destroy() }
        speechRecognizer = null
    }

    fun startWakeWordLoop(
        onWakeDetected: (String?) -> Unit,
        onError: (String) -> Unit
    ) {
        if (!hasMicPermission()) {
            onError("Wake word के लिए RECORD_AUDIO अनुमति दें।")
            return
        }
        wakeListening = true
        scheduleWakeCycle(onWakeDetected, onError)
    }

    private fun scheduleWakeCycle(
        onWakeDetected: (String?) -> Unit,
        onError: (String) -> Unit
    ) {
        if (!wakeListening) return
        mainHandler.post {
            if (!wakeListening || !SpeechRecognizer.isRecognitionAvailable(context)) return@post
            runCatching { wakeRecognizer?.destroy() }
            val rec = SpeechRecognizer.createSpeechRecognizer(context)
            wakeRecognizer = rec
            rec.setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) = Unit
                override fun onBeginningOfSpeech() = Unit
                override fun onRmsChanged(rmsdB: Float) = Unit
                override fun onBufferReceived(buffer: ByteArray?) = Unit
                override fun onEndOfSpeech() = Unit
                override fun onError(error: Int) {
                    if (wakeListening && error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) {
                        wakeListening = false
                        onError("Wake word mic permission denied.")
                        return
                    }
                    if (wakeListening) {
                        mainHandler.postDelayed({ scheduleWakeCycle(onWakeDetected, onError) }, 450)
                    }
                }
                override fun onResults(results: Bundle?) {
                    val text = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        ?.firstOrNull()?.trim().orEmpty()
                    if (wakeWordRegex.containsMatchIn(text)) {
                        val trailing = text.replace(wakeWordRegex, "").trim(' ', ',', '.')
                        onWakeDetected(trailing.takeIf { it.isNotEmpty() })
                    }
                    if (wakeListening) {
                        mainHandler.postDelayed({ scheduleWakeCycle(onWakeDetected, onError) }, 350)
                    }
                }
                override fun onPartialResults(partialResults: Bundle?) = Unit
                override fun onEvent(eventType: Int, params: Bundle?) = Unit
            })
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-IN")
            }
            runCatching { rec.startListening(intent) }
        }
    }

    fun stopWakeWord() {
        wakeListening = false
        mainHandler.post {
            runCatching { wakeRecognizer?.stopListening() }
            runCatching { wakeRecognizer?.destroy() }
            wakeRecognizer = null
        }
    }

    fun speak(
        text: String,
        settings: VoiceSettings,
        onStart: () -> Unit,
        onAmplitude: (Float) -> Unit,
        onEnd: () -> Unit
    ) {
        if (text.isBlank()) {
            onEnd()
            return
        }
        stopSpeaking()
        onStart()
        scope.launch {
            val wavBase64 = repository.synthesizeTts(
                text = text,
                voiceName = settings.voiceName,
                languageMode = settings.languageMode,
                speed = settings.speed
            )
            if (wavBase64 != null) {
                playWavBase64(wavBase64, settings, onAmplitude, onEnd)
            } else {
                speakWithAndroidTts(text, settings, onAmplitude, onEnd)
            }
        }
    }

    private fun playWavBase64(
        wavBase64: String,
        settings: VoiceSettings,
        onAmplitude: (Float) -> Unit,
        onEnd: () -> Unit
    ) {
        runCatching {
            val bytes = Base64.decode(wavBase64, Base64.DEFAULT)
            val tempFile = File(context.cacheDir, "zyvra_tts_${System.currentTimeMillis()}.wav")
            tempFile.writeBytes(bytes)

            val pcmOffset = if (bytes.size > 44) 44 else 0
            val sampleRate = if (bytes.size >= 28) {
                ByteBuffer.wrap(bytes, 24, 4).order(ByteOrder.LITTLE_ENDIAN).int.coerceIn(8000, 48000)
            } else 24000

            val player = MediaPlayer().apply {
                setDataSource(tempFile.absolutePath)
                setVolume(settings.volume.coerceIn(0f, 1f), settings.volume.coerceIn(0f, 1f))
                prepare()
                playbackParams = PlaybackParams()
                    .setSpeed(settings.speed.coerceIn(0.6f, 1.5f))
                    .setPitch(settings.pitch.coerceIn(0.7f, 1.3f))
                setOnCompletionListener {
                    amplitudeJob?.cancel()
                    onAmplitude(0f)
                    runCatching { tempFile.delete() }
                    release()
                    if (mediaPlayer === this) mediaPlayer = null
                    onEnd()
                }
                setOnErrorListener { _, _, _ ->
                    amplitudeJob?.cancel()
                    onAmplitude(0f)
                    runCatching { tempFile.delete() }
                    release()
                    if (mediaPlayer === this) mediaPlayer = null
                    onEnd()
                    true
                }
                start()
            }
            mediaPlayer = player

            amplitudeJob?.cancel()
            amplitudeJob = scope.launch(Dispatchers.Default) {
                while (isActive && mediaPlayer === player && player.isPlaying) {
                    val posMs = player.currentPosition
                    val sampleIdx = ((posMs / 1000.0) * sampleRate).toInt()
                    val byteIdx = pcmOffset + sampleIdx * 2
                    val windowBytes = min(960, bytes.size - byteIdx)
                    if (byteIdx >= pcmOffset && windowBytes >= 4) {
                        var sumSq = 0.0
                        val count = windowBytes / 2
                        for (i in 0 until count) {
                            val lo = bytes[byteIdx + i * 2].toInt() and 0xFF
                            val hi = bytes[byteIdx + i * 2 + 1].toInt()
                            val sample = (hi shl 8) or lo
                            val norm = sample / 32768.0
                            sumSq += norm * norm
                        }
                        val rms = sqrt(sumSq / count).toFloat()
                        onAmplitude((rms * 4.2f).coerceIn(0.08f, 1f))
                    }
                    delay(45)
                }
            }
        }.onFailure {
            speakWithAndroidTts("Audio ready.", settings, onAmplitude, onEnd)
        }
    }

    private fun speakWithAndroidTts(
        text: String,
        settings: VoiceSettings,
        onAmplitude: (Float) -> Unit,
        onEnd: () -> Unit
    ) {
        val tts = androidTts
        if (!ttsReady || tts == null) {
            onAmplitude(0f)
            onEnd()
            return
        }
        val locale = if (settings.languageMode == LanguageMode.ENGLISH) Locale("en", "IN") else Locale("hi", "IN")
        tts.language = locale
        tts.setSpeechRate(settings.speed.coerceIn(0.6f, 1.5f))
        tts.setPitch(settings.pitch.coerceIn(0.7f, 1.3f))
        val utterId = "zyvra-${System.currentTimeMillis()}"
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                amplitudeJob?.cancel()
                amplitudeJob = scope.launch {
                    var phase = 0f
                    while (isActive) {
                        phase += 0.45f
                        onAmplitude((0.45f + 0.35f * kotlin.math.sin(phase)).coerceIn(0.15f, 0.9f))
                        delay(70)
                    }
                }
            }
            override fun onDone(utteranceId: String?) {
                amplitudeJob?.cancel()
                onAmplitude(0f)
                onEnd()
            }
            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                amplitudeJob?.cancel()
                onAmplitude(0f)
                onEnd()
            }
        })
        tts.speak(text.take(500), TextToSpeech.QUEUE_FLUSH, null, utterId)
    }

    fun stopSpeaking() {
        amplitudeJob?.cancel()
        amplitudeJob = null
        runCatching { mediaPlayer?.stop() }
        runCatching { mediaPlayer?.release() }
        mediaPlayer = null
        runCatching { androidTts?.stop() }
    }

    fun startLiveVoice(
        settings: VoiceSettings,
        onStatus: (String, String) -> Unit,
        onInputTranscript: (String) -> Unit,
        onOutputTranscript: (String) -> Unit,
        onTurnComplete: () -> Unit,
        onAmplitude: (Float) -> Unit
    ) {
        if (liveRunning) return
        if (!hasMicPermission()) {
            onStatus("error", "माइक्रोफोन अनुमति (RECORD_AUDIO) आवश्यक है।")
            return
        }
        onStatus("connecting", "Live Voice WebSocket कनेक्ट हो रहा है...")

        val playerMinBuf = AudioTrack.getMinBufferSize(
            24000,
            AudioFormat.CHANNEL_OUT_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(4800)

        audioTrack = AudioTrack.Builder()
            .setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
            )
            .setAudioFormat(
                AudioFormat.Builder()
                    .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                    .setSampleRate(24000)
                    .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
                    .build()
            )
            .setBufferSizeInBytes(playerMinBuf)
            .setTransferMode(AudioTrack.MODE_STREAM)
            .build().apply { play() }

        liveWebSocket = repository.openLiveVoiceSocket(
            voiceName = settings.voiceName,
            languageMode = settings.languageMode,
            listener = object : WebSocketListener() {
                override fun onMessage(webSocket: WebSocket, text: String) {
                    runCatching {
                        val json = JSONObject(text)
                        if (json.optBoolean("ready", false)) {
                            liveRunning = true
                            beginMicPcmCapture(webSocket, onAmplitude)
                            onStatus("connected", "सुन रहा हूँ — हिंदी, Hinglish या English में बोलें")
                        }
                        json.optString("inputTranscript").takeIf { it.isNotEmpty() }?.let(onInputTranscript)
                        json.optString("outputTranscript").takeIf { it.isNotEmpty() }?.let(onOutputTranscript)
                        json.optString("audio").takeIf { it.isNotEmpty() }?.let { b64 ->
                            val pcm = Base64.decode(b64, Base64.DEFAULT)
                            audioTrack?.write(pcm, 0, pcm.size)
                            onAmplitude(computePcmRms(pcm))
                        }
                        if (json.optBoolean("interrupted", false)) {
                            audioTrack?.pause()
                            audioTrack?.flush()
                            audioTrack?.play()
                        }
                        if (json.optBoolean("turnComplete", false)) {
                            onAmplitude(0f)
                            onTurnComplete()
                        }
                        json.optString("error").takeIf { it.isNotEmpty() }?.let { err ->
                            onStatus("error", err)
                            stopLiveVoice()
                        }
                    }
                }

                override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) {
                    stopLiveVoice()
                    onStatus("error", t.localizedMessage ?: "Live Voice WebSocket failed")
                }

                override fun onClosed(webSocket: WebSocket, code: Int, reason: String) {
                    val was = liveRunning
                    stopLiveVoice()
                    if (was) onStatus("disconnected", "लाइव वॉइस सत्र समाप्त हुआ।")
                }
            }
        )
    }

    private fun beginMicPcmCapture(ws: WebSocket, onAmplitude: (Float) -> Unit) {
        if (!hasMicPermission()) return
        val minBuf = AudioRecord.getMinBufferSize(
            16000,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT
        ).coerceAtLeast(3200)

        val recorder = AudioRecord(
            MediaRecorder.AudioSource.VOICE_COMMUNICATION,
            16000,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            minBuf
        )
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            return
        }
        audioRecord = recorder
        recorder.startRecording()

        micStreamJob = scope.launch(Dispatchers.IO) {
            val buf = ByteArray(2048)
            while (isActive && liveRunning) {
                val read = recorder.read(buf, 0, buf.size)
                if (read > 0) {
                    onAmplitude(computePcmRms(buf, read))
                    val b64 = Base64.encodeToString(buf, 0, read, Base64.NO_WRAP)
                    ws.send(JSONObject().put("audio", b64).toString())
                }
            }
        }
    }

    private fun computePcmRms(pcm: ByteArray, length: Int = pcm.size): Float {
        if (length < 2) return 0f
        var sumSq = 0.0
        val samples = length / 2
        for (i in 0 until samples) {
            val lo = pcm[i * 2].toInt() and 0xFF
            val hi = pcm[i * 2 + 1].toInt()
            val v = ((hi shl 8) or lo) / 32768.0
            sumSq += v * v
        }
        return (sqrt(sumSq / samples).toFloat() * 4.5f).coerceIn(0f, 1f)
    }

    fun stopLiveVoice() {
        liveRunning = false
        micStreamJob?.cancel()
        micStreamJob = null
        runCatching { liveWebSocket?.close(1000, "Stopped") }
        liveWebSocket = null
        runCatching { audioRecord?.stop() }
        runCatching { audioRecord?.release() }
        audioRecord = null
        runCatching { audioTrack?.stop() }
        runCatching { audioTrack?.release() }
        audioTrack = null
    }

    fun release() {
        stopDictation()
        stopWakeWord()
        stopSpeaking()
        stopLiveVoice()
        runCatching { androidTts?.shutdown() }
        androidTts = null
    }
}
