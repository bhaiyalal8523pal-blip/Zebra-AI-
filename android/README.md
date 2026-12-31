# ZYVRA X — Native Android (Kotlin + Jetpack Compose)

> **Creator Identity**: Bhaiya Lal Pal · Bahar Ganj  
> **Slogan**: *DON'T JUST TALK. UNDERSTAND, EXECUTE & DELIVER.*

This directory contains the native Android Kotlin + Jetpack Compose migration of **ZYVRA X**, preserving all 18 modules, holographic upper-body female AI assistant avatar with real-time voice lip-sync, CameraX live vision, Media Studio Bitmap processing, Android Intent automation, persistent Memory/History, and secure HTTPS/WSS backend proxy integration.

## Security Architecture (Zero API Keys in APK)
- **No `GEMINI_API_KEY` or secret credentials are embedded in Kotlin code, `BuildConfig`, `strings.xml`, or the APK.**
- All Gemini Brain, Task Planner, Web Search, URL Reader, Website/Android Builder, Vision, Screen AI, Media Art, TTS, and Live Voice WebSocket (`/ws/live`) calls connect over HTTPS/WSS to the ZYVRA X Express backend (`ZyvraRepository.kt`).
- Configurable backend URLs in **Guard** tab:
  - Cloud Dev: `https://ais-dev-6cohgzk5nhhoehrw43ulzf-209536696870.asia-southeast1.run.app`
  - Cloud Prod: `https://ais-pre-6cohgzk5nhhoehrw43ulzf-209536696870.asia-southeast1.run.app`
  - Local Android Emulator (`server.ts` on host port 3000): `http://10.0.2.2:3000` (cleartext restricted solely to `10.0.2.2` and `localhost` via `network_security_config.xml`).

## Opening & Building the APK in Android Studio
1. Install **Android Studio Ladybug (2024.2.1)** or newer with **Android SDK Platform 35**, **Build-Tools 35**, and **JDK 17** (embedded in Android Studio).
2. Download and unzip `ZYVRA_X_ANDROID_PROJECT.zip` (or open the `/android` folder directly).
3. In Android Studio, choose **File → Open** and select the `android/` directory containing `settings.gradle.kts`.
4. Wait for **Gradle Sync** (Android Studio automatically provisions Gradle `8.10.2` from `gradle/wrapper/gradle-wrapper.properties` and downloads Jetpack Compose, OkHttp, and CameraX dependencies).
5. Connect an Android 8.0+ (`minSdk 26`) phone with USB Debugging enabled, or start an Android Emulator (API 34/35).
6. Click **Run ▶** (`app`) to install directly, or choose **Build → Build Bundle(s) / APK(s) → Build APK(s)** to generate `app-debug.apk`.
7. Open the **Guard** tab in the app to grant Microphone/Camera/Media permissions and tap **Test AI** to verify backend connectivity.
