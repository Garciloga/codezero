import SwiftUI
import UIKit

@main
struct GarcilogaApp: App {
    // PR #220 · M2: APNs registration callbacks and notification taps.
    @UIApplicationDelegateAdaptor(PushRegistrar.self) private var pushRegistrar
    var body: some Scene {
        WindowGroup {
            MobileLearningView()
        }
    }
}

struct MobileLearningView: View {
    @Environment(\.colorScheme) private var systemScheme
    @StateObject private var browser = BrowserState()
    @State private var showOfflineLessons = false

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
                    Button(BrowserCopy.text("offlinePractice")) { showOfflineLessons = true }
                        .buttonStyle(.bordered)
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
        .sheet(isPresented: $showOfflineLessons) {
            NavigationStack {
                List {
                    Section(BrowserCopy.text("offlineCase1Title")) {
                        Text(BrowserCopy.text("offlineCase1"))
                    }
                    Section(BrowserCopy.text("offlineCase2Title")) {
                        Text(BrowserCopy.text("offlineCase2"))
                    }
                    Section(BrowserCopy.text("offlineCase3Title")) {
                        Text(BrowserCopy.text("offlineCase3"))
                    }
                    Text(BrowserCopy.text("offlineDisclaimer"))
                        .font(.footnote)
                }
                .navigationTitle(BrowserCopy.text("offlineLessonsTitle"))
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button(BrowserCopy.text("close")) { showOfflineLessons = false }
                    }
                }
            }
        }
        .onAppear { browser.lockWhenReturning() }
        .onReceive(NotificationCenter.default.publisher(for: UIApplication.willResignActiveNotification)) { _ in
            browser.lockWhenReturning()
        }
        // WidgetKit may open only the fixed launcher URL, never auth/security commands.
        .onOpenURL { url in
            if browser.openPrismaWidget(url) { return }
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
            "offlinePractice": ["es": "Practicar sin conexión", "en": "Practice offline", "pt": "Praticar sem conexão", "fr": "Pratiquer hors connexion"],
            "offlineLessonsTitle": ["es": "Microlecciones sin internet", "en": "Micro-lessons without internet", "pt": "Microaulas sem internet", "fr": "Microleçons sans internet"],
            "offlineCase1Title": ["es": "Atención al cliente", "en": "Customer support", "pt": "Atendimento ao cliente", "fr": "Assistance client"],
            "offlineCase2Title": ["es": "Onboarding", "en": "Onboarding", "pt": "Onboarding", "fr": "Intégration client"],
            "offlineCase3Title": ["es": "Gestión de proyectos", "en": "Project management", "pt": "Gestão de projetos", "fr": "Gestion de projet"],
            "offlineCase1": ["es": "Describe el impacto y el siguiente paso del incidente. Nunca solicites contraseñas.", "en": "Describe the impact and next action for an incident. Never request passwords.", "pt": "Descreva o impacto e o próximo passo do incidente. Nunca peça senhas.", "fr": "Décrivez les conséquences et la prochaine action. Ne demandez jamais de mot de passe."],
            "offlineCase2": ["es": "Define un resultado verificable, un responsable y un criterio de aceptación.", "en": "Define a measurable outcome, owner and acceptance check.", "pt": "Defina um resultado verificável, um responsável e um teste de aceitação.", "fr": "Définissez un résultat vérifiable, un responsable et un test de validation."],
            "offlineCase3": ["es": "Identifica la dependencia bloqueante, el responsable y una fecha tentativa.", "en": "Identify the blocking dependency, owner and tentative date.", "pt": "Identifique a dependência bloqueante, o responsável e a data provisória.", "fr": "Identifiez la dépendance bloquante, le responsable et la date provisoire."],
            "offlineDisclaimer": ["es": "Material público orientativo. No acredita cursos ni guarda progreso.", "en": "Public practice only. It does not certify skills or save progress.", "pt": "Material público. Não certifica competências nem salva progresso.", "fr": "Contenu public. Aucune certification ni progression enregistrée."],
            "close": ["es": "Cerrar", "en": "Close", "pt": "Fechar", "fr": "Fermer"],
            "retry": ["es": "Reintentar", "en": "Retry", "pt": "Tentar novamente", "fr": "Réessayer"]
        ]
        return text[key]?[language] ?? text[key]?["es"] ?? key
    }
}
