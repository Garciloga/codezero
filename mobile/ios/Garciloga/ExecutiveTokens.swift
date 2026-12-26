import Foundation

/// Garciloga Executive design constants. Keep equal to mobile/shared/executive-tokens.json.
/// Pure Swift/Foundation: platform-independent and suitable for later native views.
enum ExecutiveTokens {
    static let ink: UInt32 = 0x073A2D
    static let actionLight: UInt32 = 0x09634D
    static let actionDark: UInt32 = 0x73D5BF
    static let canvasLight: UInt32 = 0xF6F5F0
    static let canvasDark: UInt32 = 0x0B1512
    static let cardLight: UInt32 = 0xFFFEFB
    static let cardDark: UInt32 = 0x15231E
    static let textLight: UInt32 = 0x142B24
    static let textDark: UInt32 = 0xEEF6F2
    static let mutedLight: UInt32 = 0x52665D
    static let mutedDark: UInt32 = 0xBCD0C7
    static let borderLight: UInt32 = 0xDCE4DD
    static let borderDark: UInt32 = 0x32483D
    static let scheduledLightStartHour = 8
    static let scheduledDarkStartHour = 19
    static func scheduledDark(atLocalHour hour: Int) -> Bool {
        precondition((0..<24).contains(hour), "Local hour must be 0...23")
        return hour < scheduledLightStartHour || hour >= scheduledDarkStartHour
    }
}
