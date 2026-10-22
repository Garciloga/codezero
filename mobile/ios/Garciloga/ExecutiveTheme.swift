import SwiftUI
import UIKit

/// Native *shell* colors only. The real dashboard and navigation render in Next.js.
/// No user-organization/plan authorization is inferred from these colors.
enum ExecutiveTheme {
    enum Surface {
        case canvas, card, text, muted, action, accent, border
    }

    static func color(dark: Bool, surface: Surface) -> Color {
        Color(uiColor: uiColor(dark: dark, surface: surface))
    }

    static func uiColor(dark: Bool) -> UIColor {
        uiColor(dark: dark, surface: .canvas)
    }

    static func uiColor(dark: Bool, surface: Surface) -> UIColor {
        let hex: UInt32
        switch surface {
        case .canvas: hex = dark ? ExecutiveTokens.canvasDark : ExecutiveTokens.canvasLight
        case .card: hex = dark ? ExecutiveTokens.cardDark : ExecutiveTokens.cardLight
        case .text: hex = dark ? ExecutiveTokens.textDark : ExecutiveTokens.textLight
        case .muted: hex = dark ? ExecutiveTokens.mutedDark : ExecutiveTokens.mutedLight
        case .action: hex = dark ? ExecutiveTokens.actionDark : ExecutiveTokens.actionLight
        case .accent: hex = dark ? ExecutiveTokens.actionDark : ExecutiveTokens.actionLight
        case .border: hex = dark ? ExecutiveTokens.borderDark : ExecutiveTokens.borderLight
        }
        return UIColor(
            red: CGFloat((hex >> 16) & 0xFF) / 255,
            green: CGFloat((hex >> 8) & 0xFF) / 255,
            blue: CGFloat(hex & 0xFF) / 255,
            alpha: 1
        )
    }
}
