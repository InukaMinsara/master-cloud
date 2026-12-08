import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.kapt")
}

// Load ONLY public Supabase endpoints from parent Master Cloud .env (never secret API keys)
val parentEnv = Properties()
val rootEnvFile = rootProject.file("../.env")
if (rootEnvFile.exists()) {
    rootEnvFile.readLines().forEach { line ->
        val trimmed = line.trim()
        if (trimmed.isNotEmpty() && !trimmed.startsWith("#") && trimmed.contains("=")) {
            val idx = trimmed.indexOf("=")
            val k = trimmed.substring(0, idx).trim()
            val v = trimmed.substring(idx + 1).trim().removeSurrounding("\"").removeSurrounding("'")
            if (k == "VITE_SUPABASE_URL" || k == "VITE_SUPABASE_ANON_KEY" || k == "VITE_SUPABASE_STORAGE_BUCKET") {
                parentEnv.setProperty(k, v)
            }
        }
    }
}

fun escapeBuildConfig(value: String): String =
    value.replace("\\", "\\\\").replace("\"", "\\\"")

val supabaseUrl = escapeBuildConfig(parentEnv.getProperty("VITE_SUPABASE_URL", ""))
val supabaseAnonKey = escapeBuildConfig(parentEnv.getProperty("VITE_SUPABASE_ANON_KEY", ""))
val supabaseBucket = escapeBuildConfig(parentEnv.getProperty("VITE_SUPABASE_STORAGE_BUCKET", "master-cloud-files"))

android {
    namespace = "com.mastercloud.car"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.mastercloud.car"
        minSdk = 26
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0-car"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Support 32-bit ARM Cortex-A7 (armeabi-v7a), arm64-v8a, and x86_64 (emulator)
        ndk {
            abiFilters += listOf("armeabi-v7a", "arm64-v8a", "x86_64")
        }

        buildConfigField("String", "SUPABASE_URL", "\"$supabaseUrl\"")
        buildConfigField("String", "SUPABASE_ANON_KEY", "\"$supabaseAnonKey\"")
        buildConfigField("String", "SUPABASE_STORAGE_BUCKET", "\"$supabaseBucket\"")
        buildConfigField("String", "DEFAULT_GATEWAY_URL", "\"\"")
        buildConfigField("String", "EDITION_NAME", "\"MASTER CLOUD – CAR EDITION\"")
    }

    buildTypes {
        debug {
            isMinifyEnabled = false
            applicationIdSuffix = ".debug"
            versionNameSuffix = "-debug"
        }
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            // Uses standard Android debug signing for sideload-ready APK unless release keystore is configured
            signingConfig = signingConfigs.getByName("debug")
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
        viewBinding = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf(
                "/META-INF/{AL2.0,LGPL2.1}",
                "META-INF/INDEX.LIST",
                "META-INF/io.netty.versions.properties"
            )
        }
    }
}

kapt {
    correctErrorTypes = true
    arguments {
        arg("room.schemaLocation", "$projectDir/schemas")
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.2.0")
    implementation("androidx.recyclerview:recyclerview:1.4.0")
    implementation("androidx.fragment:fragment-ktx:1.8.5")

    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-ktx:2.8.7")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")

    // WorkManager for resilient interrupted upload/download recovery
    implementation("androidx.work:work-runtime-ktx:2.10.0")

    // Room lightweight SQLite persistence
    val roomVersion = "2.7.0"
    implementation("androidx.room:room-runtime:$roomVersion")
    implementation("androidx.room:room-ktx:$roomVersion")
    kapt("androidx.room:room-compiler:$roomVersion")

    // Media3 ExoPlayer & MediaSession for video + background music playback
    val media3Version = "1.5.1"
    implementation("androidx.media3:media3-exoplayer:$media3Version")
    implementation("androidx.media3:media3-exoplayer-hls:$media3Version")
    implementation("androidx.media3:media3-ui:$media3Version")
    implementation("androidx.media3:media3-session:$media3Version")

    // OkHttp for streaming HTTPS, SSE AI responses, and resumable transfers
    implementation("com.squareup.okhttp3:okhttp:4.12.0")

    // Pure JVM Unit Tests
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
}
