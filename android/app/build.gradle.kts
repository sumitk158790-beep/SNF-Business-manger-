import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val keystoreProps = Properties()
val keystorePropsFile = rootProject.file("keystore.properties")
if (keystorePropsFile.exists()) {
    keystorePropsFile.inputStream().use { keystoreProps.load(it) }
}

val snfAppUrl = (
    providers.gradleProperty("SNF_APP_URL").orNull
        ?: System.getenv("SNF_APP_URL")
        ?: "https://ais-pre-iqninkhlvmmaw3uiyghplo-445544445349.asia-northeast1.run.app"
).trim().removeSuffix("/")

android {
    namespace = "com.snf.businessmanager"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.snf.businessmanager"
        minSdk = 24
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "SNF_APP_URL", "\"$snfAppUrl\"")
    }

    signingConfigs {
        val storePath = keystoreProps.getProperty("storeFile") ?: System.getenv("SNF_KEYSTORE_PATH")
        val storePass = keystoreProps.getProperty("storePassword") ?: System.getenv("SNF_KEYSTORE_PASSWORD")
        val alias = keystoreProps.getProperty("keyAlias") ?: System.getenv("SNF_KEY_ALIAS")
        val keyPass = keystoreProps.getProperty("keyPassword") ?: System.getenv("SNF_KEY_PASSWORD")

        if (!storePath.isNullOrBlank() && !storePass.isNullOrBlank() && !alias.isNullOrBlank() && !keyPass.isNullOrBlank()) {
            create("release") {
                storeFile = rootProject.file(storePath)
                storePassword = storePass
                keyAlias = alias
                keyPassword = keyPass
            }
        }
    }

    buildTypes {
        debug {
            isDebuggable = true
            isMinifyEnabled = false
        }
        release {
            isDebuggable = false
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfigs.findByName("release")?.let { releaseSigning ->
                signingConfig = releaseSigning
            }
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.9.3")
    implementation("androidx.swiperefreshlayout:swiperefreshlayout:1.1.0")
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("com.google.android.material:material:1.12.0")
}
