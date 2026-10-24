import Foundation

/// Presentation boundary only. All permissions, plans and progress are validated on the server.
/// Change the trusted host only after verifying the official HTTPS production domain.
enum WebOrigin {
    static let home = URL(string: "https://codezero-nine.vercel.app/")!
    private static let trustedHost = "codezero-nine.vercel.app"

    static func isTrusted(_ url: URL) -> Bool {
        guard let parts = URLComponents(url: url, resolvingAgainstBaseURL: false) else {
            return false
        }
        return parts.scheme?.lowercased() == "https"
            && parts.host?.lowercased() == trustedHost
            && parts.user == nil
            && parts.password == nil
            && (parts.port == nil || parts.port == 443)
    }

    /// A visible trusted page does not authorize its child frames to invoke device actions.
    static func mayInvokeNativeAction(source: URL?, isMainFrame: Bool) -> Bool {
        guard isMainFrame, let source else { return false }
        return isTrusted(source) && source.path == "/mobile"
    }

    /// URLs outside the trusted origin are never loaded inside the authenticated WebView.
    /// Only user-tapped HTTP(S) links and standard communication schemes may be delegated.
    static func mayOpenExternally(_ url: URL) -> Bool {
        guard let scheme = URLComponents(url: url, resolvingAgainstBaseURL: false)?
            .scheme?.lowercased() else { return false }
        return ["https", "mailto", "tel"].contains(scheme)
    }
}
