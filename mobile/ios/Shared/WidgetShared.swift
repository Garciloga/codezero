import Foundation

/// PR #220 · M7. Shared by the app and the widget extension through the App Group container.
/// Holds only the widget's own scoped token (never WebView cookies) and fetches only counts.
enum WidgetShared {
    static let appGroup = "group.com.garciloga.ios"
    static let summaryURL = URL(string: "https://codezero-nine.vercel.app/api/mobile/widget")!
    private static let tokenKey = "garciloga.widget.token.v1"

    struct Summary: Decodable {
        let pendingAssignments: Int
        let dueSoon: Int
        let unreadNotices: Int
    }

    static func validToken(_ value: String) -> Bool {
        value.range(of: "^gw_[A-Za-z0-9_-]{43}$", options: .regularExpression) != nil
    }

    static var token: String? {
        guard let value = UserDefaults(suiteName: appGroup)?.string(forKey: tokenKey), validToken(value) else { return nil }
        return value
    }

    @discardableResult
    static func save(_ value: String) -> Bool {
        guard validToken(value), let store = UserDefaults(suiteName: appGroup) else { return false }
        store.set(value, forKey: tokenKey)
        return true
    }

    static func clear() {
        UserDefaults(suiteName: appGroup)?.removeObject(forKey: tokenKey)
    }

    /// Returns nil on any failure; a 401 also clears the token so the widget falls back to public mode.
    static func fetch(completion: @escaping (Summary?) -> Void) {
        guard let token else { completion(nil); return }
        var request = URLRequest(url: summaryURL, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 8)
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        URLSession.shared.dataTask(with: request) { data, response, _ in
            let status = (response as? HTTPURLResponse)?.statusCode ?? 0
            if status == 401 { clear() }
            guard status == 200, let data, let summary = try? JSONDecoder().decode(Summary.self, from: data) else {
                completion(nil); return
            }
            completion(summary)
        }.resume()
    }
}
