import SwiftUI
import UIKit

@main
struct GarcilogaApp: App {
    var body: some Scene {
        WindowGroup {
            MobileLearningView()
        }
    }
}

struct MobileLearningView: View {
    @Environment(\.colorScheme) private var systemScheme
    @StateObject private var browser = BrowserState()

    private var dark: Bool {
        browser.pageIsDark ?? (systemScheme == .dark)
    }

    var body: some View {
        ZStack(alignment: .top) {
            ExecutiveTheme.color(dark: dark, surface: .canvas)
                .ignoresSafeArea()

            // Executive uses the same authorized web application as Android.
            // The iPhone shell must not reimplement entitlements or progress.
            BrowserContainer(state: browser)
                .accessibilityLabel(BrowserCopy.text("webview"))

            if browser.failed {
                VStack(spacing: 18) {
                    Image(systemName: "wifi.slash")
                        .font(.system(size: 38, weight: .light))
                        .accessibilityHidden(true)
                        .foregroundStyle(ExecutiveTheme.color(dark: dark, surface: .accent))
                    Text(BrowserCopy.text("offlineTitle"))
                        .font(.system(.title2, design: .rounded, weight: .semibold))
                    Text(BrowserCopy.text("offlineDetail"))
                        .font(.body)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(ExecutiveTheme.color(dark: dark, surface: .muted))
                    Button(BrowserCopy.text("retry")) {
                        browser.retry()
                    }
                    .buttonStyle(.borderedProminent)
                    .tint(ExecutiveTheme.color(dark: dark, surface: .action))
                    .accessibilityIdentifier("retryConnection")
                    .controlSize(.large)
                }
                .foregroundStyle(ExecutiveTheme.color(dark: dark, surface: .text))
                .padding(28)
                .frame(maxWidth: 440)
                .background(
                    ExecutiveTheme.color(dark: dark, surface: .card),
                    in: RoundedRectangle(cornerRadius: 22, style: .continuous)
                )
                .overlay(
                    RoundedRectangle(cornerRadius: 22, style: .continuous)
                        .strokeBorder(
                            ExecutiveTheme.color(dark: dark, surface: .border),
                            lineWidth: 1
                        )
                )
                .padding(22)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(ExecutiveTheme.color(dark: dark, surface: .canvas))
            } else if browser.loading {
                ProgressView()
                    .progressViewStyle(.linear)
                    .tint(ExecutiveTheme.color(dark: dark, surface: .action))
                    .accessibilityLabel(BrowserCopy.text("loading"))
                    .accessibilityIdentifier("webLoading")
            }

            if browser.locked {
                VStack(spacing: 16) {
                    Image(systemName: "lock.shield")
                        .font(.system(size: 38, weight: .medium))
                    Text(BrowserCopy.text("securityTitle"))
                        .font(.system(.title2, design: .rounded, weight: .semibold))
                    Text(BrowserCopy.text("securityDescription"))
                        .font(.body)
                        .multilineTextAlignment(.center)
                    Button(BrowserCopy.text("unlock")) { browser.unlock() }
                        .buttonStyle(.borderedProminent)
                        .controlSize(.large)
                    if let message = browser.securityMessage {
                        Text(message).font(.footnote).multilineTextAlignment(.center)
                    }
                }
                .foregroundStyle(Color.white)
                .padding(28)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .background(Color(red: 7/255, green: 58/255, blue: 45/255))
                .ignoresSafeArea()
                .accessibilityIdentifier("privacyLock")
            }
        }
        .onAppear { browser.lockWhenReturning() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willResignActiveNotification)) { _ in
            browser.lockWhenReturning()
        }
        // WidgetKit may open only the fixed launcher URL, never auth/security commands.
        .onOpenURL { url in
            guard url.scheme == "garciloga" && url.host == "open" &&
                (url.path.isEmpty || url.path == "/") else { return }
            browser.retry()
        }
        // Foreground refresh also handles SPA theme changes without a JS-native bridge.
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.didBecomeActiveNotification)) { _ in
            browser.refreshExecutiveAppearance()
            browser.lockWhenReturning()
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
            "securityTitle": ["es": "Garciloga protegida", "en": "Garciloga locked", "pt": "Garciloga protegida", "fr": "Garciloga protégé"],
            "securityDescription": ["es": "Confirma tu identidad para continuar.", "en": "Verify your identity to continue.", "pt": "Confirme sua identidade para continuar.", "fr": "Confirmez votre identité pour continuer."],
            "unlock": ["es": "Desbloquear", "en": "Unlock", "pt": "Desbloquear", "fr": "Déverrouiller"],
            "retry": ["es": "Reintentar", "en": "Retry", "pt": "Tentar novamente", "fr": "Réessayer"]
        ]
        return text[key]?[language] ?? text[key]?["es"] ?? key
    }
}
