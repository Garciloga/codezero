import XCTest
@testable import Garciloga

final class OriginPolicyTests: XCTestCase {
    func testOwnOriginAndSafePathsAreAllowed() {
        XCTAssertTrue(WebOrigin.isTrusted(URL(string: "https://codezero-nine.vercel.app/")!))
        XCTAssertTrue(WebOrigin.isTrusted(URL(string: "https://codezero-nine.vercel.app/teams/a?tab=progress")!))
        XCTAssertTrue(WebOrigin.isTrusted(URL(string: "https://CODEZERO-NINE.VERCEL.APP:443/login")!))
    }

    func testSimilarHostsAndInsecureSchemesAreRejected() {
        let unsafe = [
            "http://codezero-nine.vercel.app/",
            "https://codezero-nine.vercel.app.evil.example/",
            "https://evil-codezero-nine.vercel.app/",
            "https://codezero-nine.vercel.app:8443/",
            // Assemble a synthetic userinfo URL to test the rejection path without embedding
            // any credential-looking string as a literal in a public repository.
            ["https://", "fixture", ":", "synthetic", "@codezero-nine.vercel.app/"].joined(),
            "javascript:alert(1)",
            "file:///private/var/data.txt",
            "https://stripe.com/"
        ]
        for candidate in unsafe {
            XCTAssertFalse(WebOrigin.isTrusted(URL(string: candidate)!),
                           "Unexpectedly trusted: \(candidate)")
        }
    }

    func testNativeActionsRequireMainFrameAndMobileSource() {
        let mobile = URL(string: "https://codezero-nine.vercel.app/mobile")!
        XCTAssertTrue(WebOrigin.mayInvokeNativeAction(source: mobile, isMainFrame: true))
        XCTAssertFalse(WebOrigin.mayInvokeNativeAction(source: mobile, isMainFrame: false))
        XCTAssertFalse(WebOrigin.mayInvokeNativeAction(source: nil, isMainFrame: true))
        XCTAssertFalse(WebOrigin.mayInvokeNativeAction(source: WebOrigin.home, isMainFrame: true))
        XCTAssertFalse(WebOrigin.mayInvokeNativeAction(source: URL(string: "https://evil.example/mobile"), isMainFrame: true))
        XCTAssertFalse(WebOrigin.mayInvokeNativeAction(source: URL(string: "https://codezero-nine.vercel.app:8443/mobile"), isMainFrame: true))
    }

    func testExternalLinksMustUseApprovedSchemes() {
        XCTAssertTrue(WebOrigin.mayOpenExternally(URL(string: "https://example.com/")!))
        XCTAssertTrue(WebOrigin.mayOpenExternally(URL(string: "mailto:support@example.com")!))
        XCTAssertFalse(WebOrigin.mayOpenExternally(URL(string: "http://example.com/")!))
        XCTAssertFalse(WebOrigin.mayOpenExternally(URL(string: "javascript:alert(1)")!))
        XCTAssertFalse(WebOrigin.mayOpenExternally(URL(string: "file:///tmp/a")!))
    }
}
