plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

// Configuration is optional for local shell builds. Supply a test project file for connected builds.
val googleConfigPresent = listOf("google-services.json", "src/debug/google-services.json",
    "src/release/google-services.json").any { file(it).exists() }
if (googleConfigPresent) {
    apply(plugin = "com.google.gms.google-services")
}

// Read only Firebase platform values from the local file or the build environment.
val localFirebase = listOf(rootProject.file("env.local"), rootProject.file("../env.local"))
    .firstOrNull { it.exists() }?.readLines()
    ?.mapNotNull { line ->
        val clean = line.trim().removePrefix("export ")
        if (clean.isEmpty() || clean.startsWith("#") || !clean.contains("=")) null
        else clean.substringBefore("=").trim() to clean.substringAfter("=").trim().removeSurrounding(34.toChar().toString()).removeSurrounding("'")
    }?.toMap().orEmpty()
fun firebaseValue(key: String) = providers.environmentVariable(key).orNull ?: localFirebase[key]
if (!googleConfigPresent && firebaseValue("EXPO_PUBLIC_FIREBASE_APP_ID")?.contains(":web:") == true) {
    logger.warn("Firebase configuration uses a Web app ID. Supply Android app configuration for verified device testing.")
}
val firebaseResources = mapOf(
    "google_app_id" to "EXPO_PUBLIC_FIREBASE_APP_ID",
    "google_api_key" to "EXPO_PUBLIC_FIREBASE_API_KEY",
    "gcm_defaultSenderId" to "EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
    "project_id" to "EXPO_PUBLIC_FIREBASE_PROJECT_ID",
    "google_storage_bucket" to "EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET"
)

val signingVariables = listOf("BUDGETT_KEYSTORE", "BUDGETT_STORE_PASSWORD", "BUDGETT_KEY_ALIAS", "BUDGETT_KEY_PASSWORD")
val signingValues = signingVariables.associateWith { System.getenv(it) }
val hasSigning = signingValues.values.all { !it.isNullOrBlank() }
require(hasSigning || signingValues.values.none { !it.isNullOrBlank() }) {
    "Set all four BUDGETT signing environment variables, or leave all unset."
}

android {
    namespace = "com.budgett.app"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.budgett.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 3
        versionName = "0.1.0"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        if (!googleConfigPresent && firebaseResources.values.all { !firebaseValue(it).isNullOrBlank() }) {
            firebaseResources.forEach { (resource, key) -> resValue("string", resource, firebaseValue(key)!!) }
        }
    }

    buildFeatures {
        compose = true
        resValues = true
    }

    signingConfigs {
        if (hasSigning) create("localRelease") {
            storeFile = rootProject.file(signingValues.getValue("BUDGETT_KEYSTORE")!!)
            storePassword = signingValues["BUDGETT_STORE_PASSWORD"]
            keyAlias = signingValues["BUDGETT_KEY_ALIAS"]
            keyPassword = signingValues["BUDGETT_KEY_PASSWORD"]
        }
    }

    buildTypes {
        debug {
            versionNameSuffix = "-debug"
        }
        release {
            if (hasSigning) signingConfig = signingConfigs.getByName("localRelease")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(platform(libs.compose.bom))
    implementation(libs.compose.ui)
    implementation(libs.compose.foundation)
    implementation(libs.compose.material3)
    implementation(libs.compose.ui.tooling.preview)
    implementation(libs.activity.compose)
    implementation(libs.navigation.compose)
    debugImplementation(libs.compose.ui.tooling)
    implementation(platform(libs.firebase.bom))
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")
    implementation(libs.firebase.auth)
    implementation(libs.firebase.firestore)
    implementation(libs.firebase.storage)
    implementation(libs.coroutines.play)
    implementation(libs.datastore)
    implementation(libs.lifecycle.compose)
    implementation(libs.lifecycle.viewmodel)
    testImplementation(libs.junit)
    testImplementation(libs.coroutines.test)
}
