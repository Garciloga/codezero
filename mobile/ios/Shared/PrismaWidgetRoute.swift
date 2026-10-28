import Foundation

/// Opt-in development launcher. It carries no cookies, tokens, attempt IDs,
/// evidence, company information or grades; web authorization remains mandatory.
enum PrismaWidgetRoute {
    static var enabled: Bool {
        #if DEBUG && PRISMA_WIDGET_PREVIEW
        return true
        #else
        return false
        #endif
    }
    static let launcher = URL(string: "garciloga://prisma")!
    static func path(for url: URL) -> String? {
        guard enabled, let parts = URLComponents(url: url, resolvingAgainstBaseURL: false),
              parts.scheme == "garciloga", parts.host == "prisma", parts.user == nil,
              parts.password == nil, parts.port == nil, parts.query == nil,
              parts.fragment == nil, parts.path.isEmpty else { return nil }
        return "/detroid/experiencia"
    }
}
