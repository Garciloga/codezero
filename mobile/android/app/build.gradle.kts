import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val garcilogaUrl = providers.gradleProperty("garcilogaUrl")
    .orElse("https://codezero-nine.vercel.app")
    .get()
require(garcilogaUrl.startsWith("https://")) {
    "garcilogaUrl debe usar HTTPS"
}
require(garcilogaUrl.removePrefix("https://").substringBefore('/').isNotBlank()) {
    "garcilogaUrl requiere un nombre de host"
}

// PR #220 · M2: Firebase Cloud Messaging se configura por propiedades de Gradle (no secretas):
// -PfcmProjectId=… -PfcmAppId=… -PfcmApiKey=… -PfcmSenderId=…  Sin ellas el push queda apagado.
val localFcm = Properties().apply {
    val file = rootProject.file("fcm.local.properties")
    if (file.isFile) file.inputStream().use { load(it) }
}
fun optionalProperty(name: String) = providers.gradleProperty(name).orElse(localFcm.getProperty(name, "")).get()
val fcmProjectId = optionalProperty("fcmProjectId")
val fcmAppId = optionalProperty("fcmAppId")
val fcmApiKey = optionalProperty("fcmApiKey")
val fcmSenderId = optionalProperty("fcmSenderId")
listOf(fcmProjectId, fcmAppId, fcmApiKey, fcmSenderId).forEach {
    require(it.all { c -> c.isLetterOrDigit() || c in ":-_." }) { "Valor FCM inválido" }
}

android {
    namespace = "com.garciloga.android"
    compileSdk = 36
    buildToolsVersion = "36.0.0"

    defaultConfig {
        applicationId = "com.garciloga.android"
        manifestPlaceholders["garcilogaAppLabel"] = "@string/app_name"
        minSdk = 26
        targetSdk = 35
        versionCode = 13
        versionName = "1.3.2"
        buildConfigField("String", "APP_URL", "\"$garcilogaUrl\"")
        // Fixed Prisma launcher only. Never enabled in a distributable release.
        buildConfigField("boolean", "PRISMA_WIDGET_PREVIEW", "false")
        buildConfigField("String", "FCM_PROJECT_ID", "\"$fcmProjectId\"")
        buildConfigField("String", "FCM_APP_ID", "\"$fcmAppId\"")
        buildConfigField("String", "FCM_API_KEY", "\"$fcmApiKey\"")
        buildConfigField("String", "FCM_SENDER_ID", "\"$fcmSenderId\"")
        resourceConfigurations += listOf("es", "en", "fr", "pt")
    }

    buildFeatures {
        buildConfig = true
    }
    testOptions {
        unitTests.isIncludeAndroidResources = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }

    // Opt-in review variant: installs alongside the official app and cannot contact production by default.
    val reviewBuild = providers.gradleProperty("garcilogaReview").orNull == "true"
    if (reviewBuild) {
        val reviewUrl = providers.gradleProperty("garcilogaReviewUrl").orElse("https://garciloga-w2-qa-mobile-20261018-codezerov1.vercel.app").get()
        require(reviewUrl == "https://garciloga-w2-qa-mobile-20261018-codezerov1.vercel.app") { "La revisión solo permite el entorno QA verificado" }
        sourceSets.getByName("debug").res.srcDir("src/review/res")
        defaultConfig {
            applicationId = "com.garciloga.android.review"
            // Isolated Orbit X F3 review build; official 1.3.2 version remains unchanged.
            versionNameSuffix = "-review-orbit-f3"
            resValue("string", "review_app_name", "Garciloga Orbit X F3")
            manifestPlaceholders["garcilogaAppLabel"] = "@string/review_app_name"
            buildConfigField("String", "APP_URL", "\"$reviewUrl\"")
        }
    }

    // Explicit owner-approved production preview, separate from the installed app.
    val productionPreview = providers.gradleProperty("garcilogaProductionPreview").orNull == "true"
    require(!(productionPreview && reviewBuild)) { "Choose QA review or production preview" }
    if (productionPreview) {
        defaultConfig {
            applicationId = "com.garciloga.android.preview"
            versionNameSuffix = "-preview"
            resValue("string", "production_preview_name", "Garciloga Prueba")
            manifestPlaceholders["garcilogaAppLabel"] = "@string/production_preview_name"
        }
    }

    // Disposable Nara device-test package. It never replaces the official app.
    val naraQa = providers.gradleProperty("naraQa").orNull == "true"
    if (naraQa) {
        require(!reviewBuild && !productionPreview) { "Nara QA uses its own isolated package" }
        require(garcilogaUrl == "https://codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app") { "Nara QA requires the attested QA branch origin" }
        defaultConfig {
            applicationId = "com.garciloga.android.naraqa"
            versionNameSuffix = "-nara-qa"
            resValue("string", "nara_qa_name", "Garciloga Nara QA")
            manifestPlaceholders["garcilogaAppLabel"] = "@string/nara_qa_name"
        }
    }

    buildTypes {
        getByName("debug") {
            buildConfigField("boolean", "PRISMA_WIDGET_PREVIEW", (optionalProperty("prismaWidgetPreview") == "true").toString())
            isDebuggable = true
            isMinifyEnabled = false
        }
        getByName("release") {
            isDebuggable = false
            buildConfigField("boolean", "PRISMA_WIDGET_PREVIEW", "false")
            isMinifyEnabled = false
            // No se incluyen llaves de firma; firmar únicamente desde tu equipo.
        }
    }
}

// Sin tokens de Supabase ni SDK de Stripe en el APK: la plataforma publicada aplica sesiones,
// planes, permisos, progreso y pagos. Firebase Messaging solo transporta avisos genéricos (PR #220 · M2)
// y se inicializa únicamente si la compilación incluye la configuración FCM.
dependencies {
    implementation("com.google.firebase:firebase-messaging:24.1.0")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.14.1")
}

// Robolectric's resolver needs a writable home in sandboxed CI. Pass only non-secret network settings.
tasks.withType<Test>().configureEach {
    val testHome = layout.buildDirectory.dir("test-home").get().asFile
    doFirst { testHome.mkdirs() }
    systemProperty("user.home", testHome.absolutePath)
    listOf("https.proxyHost", "https.proxyPort", "http.proxyHost", "http.proxyPort", "javax.net.ssl.trustStore").forEach { name ->
        System.getProperty(name)?.let { value -> systemProperty(name, value) }
    }
}
