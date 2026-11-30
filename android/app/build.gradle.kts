plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "io.github.metroharta.metrobrowser"
    compileSdk = 34

    defaultConfig {
        applicationId = "io.github.metroharta.metrobrowser"
        minSdk = 26
        targetSdk = 34
        versionCode = 2
        versionName = "1.1.0"
        resourceConfigurations += listOf("ru", "en")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Сборка для установки из файла: подписываем отладочным ключом,
            // платный ключ для Google Play здесь не нужен.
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
}
