import Foundation
import SwiftUI
import UIKit
import WebKit

final class BrowserState: ObservableObject {
    @Published var loading = true
    @Published var failed = false

    weak var webView: WKWebView?

    func retry() {
        failed = false
        loading = true
        webView?.load(URLRequest(url: WebOrigin.home, cachePolicy: .reloadIgnoringLocalCacheData))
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
        configuration.defaultWebpagePreferences.allowsContentJavaScript = true
        // No native JS message handler, no app-side credentials and no injected tokens.
        let view = WKWebView(frame: .zero, configuration: configuration)
        view.navigationDelegate = context.coordinator
        view.uiDelegate = context.coordinator
        view.isOpaque = false
        view.backgroundColor = UIColor(red: 241 / 255, green: 246 / 255, blue: 243 / 255, alpha: 1)
        view.scrollView.contentInsetAdjustmentBehavior = .automatic
        state.webView = view
        view.load(URLRequest(url: WebOrigin.home))
        return view
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Content updates come from the existing authorized web session.
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate {
        private let state: BrowserState

        init(state: BrowserState) {
            self.state = state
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
