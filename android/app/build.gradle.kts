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
        versionCode = 18
        versionName = "B1.5.3.10"
        resourceConfigurations += listOf("ru", "en")
    }

    /* Постоянный ключ лежит в репозитории: без него каждая сборка в CI
       подписывалась новым отладочным ключом, и обновление поверх старой
       версии падало с ошибкой «Приложение не установлено». */
    signingConfigs {
        create("stable") {
            storeFile = file("metrobrowser.keystore")
            storePassword = "metrobrowser"
            keyAlias = "metrobrowser"
            keyPassword = "metrobrowser"
            storeType = "PKCS12"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("stable")
        }
        debug {
            signingConfig = signingConfigs.getByName("stable")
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

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
}