import Foundation
import UIKit
import UserNotifications

extension Notification.Name {
    static let garcilogaPushToken = Notification.Name("garciloga.push.token")
    static let garcilogaPushError = Notification.Name("garciloga.push.error")
    static let garcilogaOpenHref = Notification.Name("garciloga.push.open")
}

/// PR #220 · M2. Random per-install id so the server can revoke this phone without knowing anything else.
enum DeviceIdentity {
    private static let key = "garciloga.installation.v1"
    static func installationId() -> String {
        if let saved = UserDefaults.standard.string(forKey: key) { return saved }
        var bytes = [UInt8](repeating: 0, count: 24)
        _ = SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes)
        let id = Data(bytes).base64EncodedString()
            .replacingOccurrences(of: "+", with: "-").replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
        UserDefaults.standard.set(id, forKey: key)
        return id
    }
}

/// APNs registration and notification taps. Remote push needs the Apple Developer Program
/// (aps-environment entitlement); without it registration fails and the web shows the reason.
final class PushRegistrar: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(_ application: UIApplication, didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        NotificationCenter.default.post(name: .garcilogaPushToken, object: hex)
    }

    func application(_ application: UIApplication, didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .garcilogaPushError, object: "NOT_CONFIGURED")
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .list, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let href = response.notification.request.content.userInfo["href"] as? String
        NotificationCenter.default.post(name: .garcilogaOpenHref, object: PushRegistrar.safeHref(href))
        completionHandler()
    }

    /// Only internal relative routes, never API paths; anything else opens the inbox.
    static func safeHref(_ raw: String?) -> String {
        guard let raw, raw.count <= 300, !raw.hasPrefix("//"), !raw.hasPrefix("/api/"),
              raw.range(of: "^/[A-Za-z0-9/_?=&.%-]*$", options: .regularExpression) != nil else { return "/notifications" }
        return raw
    }
}
