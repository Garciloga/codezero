import Foundation
import LocalAuthentication
import SwiftUI
import UIKit
import UserNotifications
import WebKit
import WidgetKit

final class BrowserState: ObservableObject {
    @Published var loading = true
    @Published var failed = false

    weak var webView: WKWebView?
    private var pendingWidgetURL: URL?
    @Published var pageIsDark: Bool? = nil
    // Optional privacy barrier, not a substitute for the web's authenticated session.
    @Published var locked = false
    @Published var securityMessage: String? = nil
    private var authenticating = false
    private let biometricSetting = "garciloga.ios.device-owner-lock.v1"
    private var observers: [NSObjectProtocol] = []

    init() {
        // PR #220 · M2: APNs answers arrive through PushRegistrar and are relayed to the /mobile page.
        let center = NotificationCenter.default
        observers.append(center.addObserver(forName: .garcilogaPushToken, object: nil, queue: .main) { [weak self] note in
            guard let token = note.object as? String else { return }
            self?.dispatchNative(["type": "push-token", "platform": "ios", "installationId": DeviceIdentity.installationId(), "token": token])
        })
        observers.append(center.addObserver(forName: .garcilogaPushError, object: nil, queue: .main) { [weak self] note in
            self?.dispatchNative(["type": "push-error", "reason": (note.object as? String) ?? "UNAVAILABLE"])
        })
        observers.append(center.addObserver(forName: .garcilogaOpenHref, object: nil, queue: .main) { [weak self] note in
            guard let href = note.object as? String, let target = URL(string: href, relativeTo: WebOrigin.home)?.absoluteURL,
                  WebOrigin.isTrusted(target) else { return }
            self?.webView?.load(URLRequest(url: target))
        })
    }

    deinit { observers.forEach(NotificationCenter.default.removeObserver) }

    /// Native → web answers, delivered only to the trusted /mobile page as a CustomEvent with fixed fields.
    func dispatchNative(_ detail: [String: String]) {
        guard let view = webView, let url = view.url, WebOrigin.isTrusted(url), url.path == "/mobile",
              let data = try? JSONSerialization.data(withJSONObject: detail),
              let json = String(data: data, encoding: .utf8) else { return }
        view.evaluateJavaScript("window.dispatchEvent(new CustomEvent('garciloga-native',{detail:\(json)}))")
    }

    private func requestRemotePush() {
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { [weak self] granted, _ in
            DispatchQueue.main.async {
                guard granted else { self?.dispatchNative(["type": "push-error", "reason": "PERMISSION_DENIED"]); return }
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }

    func lockWhenReturning() {
        if UserDefaults.standard.bool(forKey: biometricSetting) && !authenticating {
            locked = true
        }
    }

    func unlock() {
        authenticate { [weak self] in self?.locked = false }
    }

    func mobileSecurityAction(_ url: URL, from webView: WKWebView, userTap: Bool) -> Bool {
        guard url.scheme == "garciloga" else { return false }
        guard userTap, let source = webView.url, WebOrigin.isTrusted(source) else { return true }
        if url.host == "reminder" && url.path == "/schedule" && source.path == "/mobile" {
            let parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
            let raw = parts?.queryItems?.first(where: { $0.name == "at" })?.value ?? ""
            if let milliseconds = Double(raw) {
                scheduleStudyReminder(milliseconds: milliseconds)
            }
            return true
        }
        if url.host == "share" && url.path == "/public" && source.path == "/mobile" {
            sharePublicAppLink(from: webView)
            return true
        }
        if url.host == "haptic" && url.path == "/tap" && source.path == "/mobile" {
            UIImpactFeedbackGenerator(style: .light).impactOccurred()
            return true
        }
        if source.path == "/mobile" && url.host == "device" && url.path == "/identify" {
            dispatchNative(["type": "device", "platform": "ios", "installationId": DeviceIdentity.installationId()])
            return true
        }
        if source.path == "/mobile" && url.host == "push" && url.path == "/register" {
            requestRemotePush()
            return true
        }
        if source.path == "/mobile" && url.host == "widget" && url.path == "/token" {
            let value = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "value" })?.value ?? ""
            let saved = WidgetShared.save(value)
            WidgetCenter.shared.reloadAllTimelines()
            dispatchNative(["type": saved ? "widget-saved" : "widget-cleared"])
            return true
        }
        if source.path == "/mobile" && url.host == "widget" && url.path == "/clear" {
            WidgetShared.clear()
            WidgetCenter.shared.reloadAllTimelines()
            dispatchNative(["type": "widget-cleared"])
            return true
        }
        guard url.host == "security" else { return true }
        switch url.path {
        case "/enable":
            authenticate { [weak self] in
                self?.locked = false
                UserDefaults.standard.set(true, forKey: self?.biometricSetting ?? "garciloga.ios.device-owner-lock.v1")
                self?.securityMessage = "Protección del dispositivo activada."
            }
        case "/disable":
            authenticate { [weak self] in
                self?.locked = false
                UserDefaults.standard.set(false, forKey: self?.biometricSetting ?? "garciloga.ios.device-owner-lock.v1")
                self?.securityMessage = "Protección desactivada."
            }
        default: break
        }
        return true
    }

    private func sharePublicAppLink(from webView: WKWebView) {
        // Fixed public homepage. Never share cookies, authenticated routes or user details.
        let sheet = UIActivityViewController(activityItems: [WebOrigin.home], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
            popover.sourceView = webView
            popover.sourceRect = CGRect(x: webView.bounds.midX, y: webView.bounds.midY, width: 1, height: 1)
        }
        let windows = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
        var presenter = windows.first(where: { $0.isKeyWindow })?.rootViewController
        while let presented = presenter?.presentedViewController { presenter = presented }
        presenter?.present(sheet, animated: true)
    }

    private func scheduleStudyReminder(milliseconds: Double) {
        let interval = milliseconds / 1000 - Date().timeIntervalSince1970
        guard interval >= 60, interval <= 30 * 24 * 60 * 60 else {
            securityMessage = "Elige una fecha entre 1 minuto y 30 días."
            return
        }
        let center = UNUserNotificationCenter.current()
        center.requestAuthorization(options: [.alert, .sound]) { [weak self] granted, _ in
            guard granted else {
                DispatchQueue.main.async { self?.securityMessage = "Avisos no autorizados en este dispositivo." }
                return
            }
            let content = UNMutableNotificationContent()
            content.title = "Garciloga"
            content.body = "Es momento de continuar tu aprendizaje."
            content.sound = .default
            let request = UNNotificationRequest(
                identifier: "garciloga-study", content: content,
                trigger: UNTimeIntervalNotificationTrigger(timeInterval: interval, repeats: false))
            center.add(request) { [weak self] error in
                DispatchQueue.main.async {
                    self?.securityMessage = error == nil
                        ? "Recordatorio local programado."
                        : "No se pudo programar el recordatorio."
                }
            }
        }
    }

    private func authenticate(success: @escaping () -> Void) {
        guard !authenticating else { return }
        let context = LAContext()
        var policyError: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &policyError) else {
            securityMessage = "Configura una contraseña o biometría en el teléfono."
            return
        }
        authenticating = true
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Proteger el acceso a Garciloga") { [weak self] allowed, _ in
            DispatchQueue.main.async {
                guard let self else { return }
                self.authenticating = false
                if allowed {
                    success()
                } else {
                    self.securityMessage = "No se confirmó la identidad; el bloqueo permanece activo."
                }
            }
        }
    }


    /// Read-only presentation probe. This is NOT a JavaScript message bridge.
    /// Server authorization remains authoritative, never this appearance value.
    func refreshExecutiveAppearance() {
        guard let view = webView,
              let url = view.url,
              WebOrigin.isTrusted(url) else { return }
        view.evaluateJavaScript("document.documentElement.getAttribute('data-appearance')") { [weak self] value, error in
            guard error == nil, let appearance = value as? String else { return }
            DispatchQueue.main.async {
                switch appearance {
                case "dark": self?.pageIsDark = true
                case "light": self?.pageIsDark = false
                default: self?.pageIsDark = nil
                }
            }
        }
    }

    func retry() {
        failed = false
        loading = true
        webView?.load(URLRequest(url: WebOrigin.home, cachePolicy: .reloadIgnoringLocalCacheData))
    }

    /// Fixed, opt-in navigation only. Keep the destination on a cold start
    /// until the WebView exists; web authentication still runs at the target.
    func openPrismaWidget(_ url: URL) -> Bool {
        guard let path = PrismaWidgetRoute.path(for: url),
              let target = URL(string: path, relativeTo: WebOrigin.home)?.absoluteURL,
              WebOrigin.isTrusted(target) else { return false }
        failed = false
        loading = true
        if let view = webView { view.load(URLRequest(url: target)) }
        else { pendingWidgetURL = target }
        return true
    }

    func takePendingWidgetURL() -> URL? {
        defer { pendingWidgetURL = nil }
        return pendingWidgetURL
    }
}

struct BrowserContainer: UIViewRepresentable {
    @ObservedObject var state: BrowserState

    func makeCoordinator() -> Coordinator {
        Coordinator(state: state)
    }

    func makeUIView(context: Context) -> WKWebView {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .default()
        configuration.applicationNameForUserAgent = "GarcilogaiOS/0.1"
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        // No native JS message handler, no app-side credentials and no injected tokens.
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = ExecutiveTheme.uiColor(dark: false)
        view.scrollView.contentInsetAdjustmentBehavior = .automatic
        state.webView = view
        view.load(URLRequest(url: state.takePendingWidgetURL() ?? WebOrigin.home))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // The web renders its own theme. Match native safe-area/background to it.
        let dark = state.pageIsDark ?? (uiView.traitCollection.userInterfaceStyle == .dark)
        let canvas = ExecutiveTheme.uiColor(dark: dark)
        uiView.backgroundColor = canvas
        uiView.scrollView.backgroundColor = canvas
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        private let state: BrowserState

        init(state: BrowserState) {
            self.state = state
        }

        // Deliberate WebKit consent only for the main-frame learning toolkit.
        // Other origins/routes and combined camera+microphone requests are rejected.
        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            guard frame.isMainFrame,
                  let visible = webView.url,
                  WebOrigin.isTrusted(visible),
                  visible.path == "/mobile",
                  origin.protocol == "https",
                  origin.host == WebOrigin.home.host,
                  (origin.port == 0 || origin.port == 443),
                  WebOrigin.isTrusted(frame.request.url ?? WebOrigin.home),
                  frame.request.url?.path == "/mobile" else {
                decisionHandler(.deny)
                return
            }
            switch type {
            case .camera, .microphone:
                decisionHandler(.prompt)
            default:
                decisionHandler(.deny)
            }
        }


        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.cancel)
                return
            }
            // Native actions require the actual initiating main frame, not just a trusted visible page.
            // A tapped iframe must never acquire device permissions through its parent.
            let trustedInitiator = WebOrigin.mayInvokeNativeAction(
                source: navigationAction.sourceFrame.request.url,
                isMainFrame: navigationAction.sourceFrame.isMainFrame)
            if state.mobileSecurityAction(url, from: webView, userTap: trustedInitiator && navigationAction.navigationType == .linkActivated) {
                decisionHandler(.cancel)
                return
            }
            if url.absoluteString == "about:blank" || WebOrigin.isTrusted(url) {
                decisionHandler(.allow)
                return
            }
            // Never follow an automatic third-party redirect in the authenticated view.
            // OAuth/SSO and magic-link callback support needs a separately reviewed flow.
            if navigationAction.navigationType == .linkActivated && WebOrigin.mayOpenExternally(url) {
                UIApplication.shared.open(url)
            }
            decisionHandler(.cancel)
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            guard navigationAction.targetFrame == nil,
                  navigationAction.navigationType == .linkActivated,
                  let url = navigationAction.request.url else {
                return nil
            }
            if WebOrigin.isTrusted(url) {
                webView.load(URLRequest(url: url))
            } else if WebOrigin.mayOpenExternally(url) {
                UIApplication.shared.open(url)
            }
            return nil
        }

        func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
            state.loading = true
            state.failed = false
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            state.loading = false
            state.failed = false
            state.refreshExecutiveAppearance()
        }

        func webView(
            _ webView: WKWebView,
            didFailProvisionalNavigation navigation: WKNavigation!,
            withError error: Error
        ) {
            markConnectionFailure(error)
        }

        func webView(
            _ webView: WKWebView,
            didFail navigation: WKNavigation!,
            withError error: Error
        ) {
            markConnectionFailure(error)
        }

        private func markConnectionFailure(_ error: Error) {
            let nsError = error as NSError
            // WKWebView uses cancellation for ordinary redirects and navigation changes.
            guard nsError.code != NSURLErrorCancelled else { return }
            state.loading = false
            state.failed = true
        }
    }
}
