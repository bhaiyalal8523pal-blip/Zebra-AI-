plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.android)
    alias(libs.plugins.kotlin.compose)
}

android {
    namespace = "com.zyvrax.assistant"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.zyvrax.assistant"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        // Security: Never store GEMINI_API_KEY in BuildConfig or APK.
        // All Gemini calls are proxied securely over HTTPS/WSS to the ZYVRA X backend.
        buildConfigField(
            "String",
            "DEFAULT_BACKEND_URL",
            "\"https://ais-dev-6cohgzk5nhhoehrw43ulzf-209536696870.asia-southeast1.run.app\""
        )
        buildConfigField(
            "String",
            "PROD_BACKEND_URL",
            "\"https://ais-pre-6cohgzk5nhhoehrw43ulzf-209536696870.asia-southeast1.run.app\""
        )
        buildConfigField(
            "String",
            "EMULATOR_BACKEND_URL",
            "\"http://10.0.2.2:3000\""
        )
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.ui)
    implementation(libs.androidx.ui.graphics)
    implementation(libs.androidx.ui.tooling.preview)
    implementation(libs.androidx.material3)
    implementation(libs.androidx.material.icons.extended)
    implementation(libs.okhttp)
    implementation(libs.androidx.camera.core)
    implementation(libs.androidx.camera.camera2)
    implementation(libs.androidx.camera.lifecycle)
    implementation(libs.androidx.camera.view)
    implementation(libs.kotlinx.coroutines.android)

    debugImplementation(libs.androidx.ui.tooling)
}
