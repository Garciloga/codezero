import XCTest
@testable import Garciloga

final class ExecutiveTokensTests: XCTestCase {
    func testScheduledModeBoundaryHours() {
        XCTAssertTrue(ExecutiveTokens.scheduledDark(atLocalHour: 7))
        XCTAssertFalse(ExecutiveTokens.scheduledDark(atLocalHour: 8))
        XCTAssertFalse(ExecutiveTokens.scheduledDark(atLocalHour: 18))
        XCTAssertTrue(ExecutiveTokens.scheduledDark(atLocalHour: 19))
        XCTAssertTrue(ExecutiveTokens.scheduledDark(atLocalHour: 23))
        XCTAssertTrue(ExecutiveTokens.scheduledDark(atLocalHour: 0))
    }

    func testExecutivePaletteConstants() {
        XCTAssertEqual(ExecutiveTokens.ink, 0x073A2D)
        XCTAssertEqual(ExecutiveTokens.canvasLight, 0xF6F5F0)
        XCTAssertEqual(ExecutiveTokens.canvasDark, 0x0B1512)
        XCTAssertEqual(ExecutiveTokens.actionLight, 0x09634D)
    }
}
