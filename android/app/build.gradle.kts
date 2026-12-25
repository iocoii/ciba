plugins { id("com.android.application") }
android {
    namespace = "it.ciba.mobile"
    compileSdk = 37
    defaultConfig { applicationId = "it.ciba.mobile"; minSdk = 28; targetSdk = 36; versionCode = (project.findProperty("codice") as String?)?.toInt() ?: 100; versionName = "1.9" }
    // La chiave sta in ~/.config/ciba-diario/firma.keystore, copia di quella usata fin dall'inizio: senza, il telefono rifiuta gli aggiornamenti.
    val firma = File(System.getProperty("user.home"), ".config/ciba-diario/firma.keystore")
    if (firma.isFile) signingConfigs.create("ciba") { storeFile = firma; storePassword = "android"; keyAlias = "androiddebugkey"; keyPassword = "android" }
    // Stessa firma dell'app già installata: si aggiorna sopra, senza perdere niente.
    // «debug» è un'app a parte, con i suoi dati: serve a provare sul telefono senza toccare il diario vero.
    buildTypes { getByName("debug") { applicationIdSuffix = ".prova"; manifestPlaceholders["nome"] = "Ciba prova" }; release { manifestPlaceholders["nome"] = "Ciba"; isMinifyEnabled = false; signingConfig = signingConfigs.findByName("ciba") ?: signingConfigs.getByName("debug") } }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
}
dependencies { implementation("androidx.core:core-ktx:1.19.1") }
