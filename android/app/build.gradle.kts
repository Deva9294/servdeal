import java.awt.image.BufferedImage
import javax.imageio.ImageIO

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("com.google.gms.google-services")
}

val releaseKeystorePath = System.getenv("ANDROID_KEYSTORE_PATH")
val releaseStorePassword = System.getenv("ANDROID_KEYSTORE_PASSWORD")
val releaseKeyAlias = System.getenv("ANDROID_KEY_ALIAS")
val releaseKeyPassword = System.getenv("ANDROID_KEY_PASSWORD")

android {
    namespace = "com.servdeal.app"
    compileSdk = 35
    defaultConfig {
        applicationId = "com.servdeal.app"
        minSdk = 23
        targetSdk = 35
        versionCode = 5
        versionName = "1.4.0"
        buildConfigField("String", "API_BASE_URL", "\"https://servdeal-backend.onrender.com/api/v1/\"")
    }
    flavorDimensions += "audience"
    productFlavors {
        create("customer") {
            dimension = "audience"
            resValue("string", "app_name", "ServDeal Customer")
            buildConfigField("String", "APP_ROLE", "\"customer\"")
            versionNameSuffix = "-customer"
        }
        create("provider") {
            dimension = "audience"
            applicationIdSuffix = ".provider"
            resValue("string", "app_name", "ServDeal Provider")
            buildConfigField("String", "APP_ROLE", "\"provider\"")
            versionNameSuffix = "-provider"
        }
        create("worker") {
            dimension = "audience"
            applicationIdSuffix = ".worker"
            resValue("string", "app_name", "ServDeal Worker")
            buildConfigField("String", "APP_ROLE", "\"worker\"")
            versionNameSuffix = "-worker"
        }
    }
    signingConfigs {
        if (!releaseKeystorePath.isNullOrBlank()) {
            create("release") {
                storeFile = file(releaseKeystorePath)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }
    buildTypes {
        getByName("release") {
            isMinifyEnabled = false
            if (!releaseKeystorePath.isNullOrBlank()) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
    buildFeatures { compose = true; buildConfig = true }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    kotlinOptions { jvmTarget = "17" }
}


/**
 * Keep all three Android flavors on the exact same source-of-truth brand icon
 * as the website. The PNG is copied at build time so no hand-redrawn S mark
 * can drift away from the live website favicon.
 */
val generatedServDealIconRes = layout.buildDirectory.dir("generated/res/servdealFavicon")
android.sourceSets.getByName("main").res.srcDir(generatedServDealIconRes)

val generateServDealLauncherIcon by tasks.registering {
    val sourceIcon = rootProject.file("../frontend/public/favicon.png")
    val outputIcon = generatedServDealIconRes.map { it.file("drawable-nodpi/servdeal_favicon.png") }
    inputs.file(sourceIcon)
    outputs.file(outputIcon)
    doLast {
        val sourceImage = ImageIO.read(sourceIcon)
            ?: throw GradleException("Unable to decode frontend/public/favicon.png")
        val normalized = BufferedImage(sourceImage.width, sourceImage.height, BufferedImage.TYPE_INT_ARGB)
        val graphics = normalized.createGraphics()
        try {
            graphics.drawImage(sourceImage, 0, 0, null)
        } finally {
            graphics.dispose()
        }
        val destination = outputIcon.get().asFile
        destination.parentFile.mkdirs()
        check(ImageIO.write(normalized, "png", destination)) {
            "Unable to write normalized ServDeal launcher icon"
        }
    }
}

tasks.named("preBuild").configure {
    dependsOn(generateServDealLauncherIcon)
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2024.12.01"))
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-messaging")
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("androidx.core:core-splashscreen:1.0.1")
    implementation("androidx.datastore:datastore-preferences:1.1.1")
    implementation("com.squareup.retrofit2:retrofit:2.11.0")
    implementation("com.squareup.retrofit2:converter-gson:2.11.0")
    implementation("com.squareup.okhttp3:okhttp:4.12.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")
    debugImplementation("androidx.compose.ui:ui-tooling")
}
