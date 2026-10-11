import SwiftUI

@main
struct GarcilogaApp: App {
    var body: some Scene {
        WindowGroup {
            MobileLearningView()
        }
    }
}

struct MobileLearningView: View {
    @StateObject private var browser = BrowserState()

    private let background = Color(red: 241 / 255, green: 246 / 255, blue: 243 / 255)
    private let foreground = Color(red: 14 / 255, green: 42 / 255, blue: 34 / 255)

    var body: some View {
        ZStack(alignment: .top) {
            background.ignoresSafeArea()
            BrowserContainer(state: browser)
                .accessibilityLabel(BrowserCopy.text("webview"))

            if browser.failed {
                VStack(spacing: 16) {
                    Image(systemName: "wifi.slash")
                        .font(.system(size: 36))
                        .accessibilityHidden(true)
                    Text(BrowserCopy.text("offlineTitle"))
                        .font(.title2.bold())
                    Text(BrowserCopy.text("offlineDetail"))
                        .font(.body)
                        .multilineTextAlignment(.center)
                    Button(BrowserCopy.text("retry")) {
                        browser.retry()
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(Color(red: 9 / 255, green: 99 / 255, blue: 77 / 255))
                    .accessibilityIdentifier("retryConnection")
                }
                .foregroundStyle(foreground)
                .padding(32)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(background)
            } else if browser.loading {
                ProgressView()
                    .progressViewStyle(.linear)
                    .tint(Color(red: 9 / 255, green: 99 / 255, blue: 77 / 255))
                    .accessibilityLabel(BrowserCopy.text("loading"))
                    .accessibilityIdentifier("webLoading")
            }
        }
    }
}

enum BrowserCopy {
    static func text(_ key: String) -> String {
        let language = Locale.preferredLanguages.first?
            .split(separator: "-").first.map(String.init) ?? "es"
        let text: [String: [String: String]] = [
            "webview": ["es": "Contenido de Garciloga", "en": "Garciloga content",
                        "pt": "Conteúdo da Garciloga", "fr": "Contenu Garciloga"],
            "loading": ["es": "Cargando", "en": "Loading", "pt": "Carregando", "fr": "Chargement"],
            "offlineTitle": ["es": "Sin conexión", "en": "No connection",
                             "pt": "Sem conexão", "fr": "Pas de connexion"],
            "offlineDetail": [
                "es": "No pudimos abrir Garciloga. Revisa tu conexión e inténtalo otra vez.",
                "en": "Garciloga could not be opened. Check your connection and try again.",
                "pt": "Não foi possível abrir a Garciloga. Verifique a conexão e tente novamente.",
                "fr": "Impossible d’ouvrir Garciloga. Vérifiez votre connexion et réessayez."
            ],
            "retry": ["es": "Reintentar", "en": "Retry", "pt": "Tentar novamente", "fr": "Réessayer"]
        ]
        return text[key]?[language] ?? text[key]?["es"] ?? key
    }
}
