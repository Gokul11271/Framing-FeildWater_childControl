plugins {
    id("com.android.application")
}

android {
    namespace = "com.farmwater360.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.farmwater360.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "2.0.0"
    }

    // The UI is the shared /app folder (same files the backend serves in the browser).
    sourceSets {
        getByName("main") {
            assets.srcDirs("../../app")
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

// No third-party dependencies: the shell uses only the Android framework,
// so it also builds offline with scripts/build_apk.ps1.
