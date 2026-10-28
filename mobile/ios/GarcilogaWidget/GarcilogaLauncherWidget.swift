import SwiftUI
import WidgetKit

// Public launcher by default. Private mode (PR #220 · M7, opt-in from /mobile) adds only counts fetched
// with the widget's own scoped token: no names, organization, titles or grades.
private struct GarcilogaLauncherEntry: TimelineEntry {
    let date: Date
    var summary: WidgetShared.Summary? = nil
}

private struct GarcilogaLauncherProvider: TimelineProvider {
    func placeholder(in context: Context) -> GarcilogaLauncherEntry {
        GarcilogaLauncherEntry(date: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (GarcilogaLauncherEntry) -> Void) {
        completion(GarcilogaLauncherEntry(date: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<GarcilogaLauncherEntry>) -> Void) {
        if WidgetShared.token != nil {
            WidgetShared.fetch { summary in
                let next = Date().addingTimeInterval(30 * 60)
                completion(Timeline(entries: [GarcilogaLauncherEntry(date: Date(), summary: summary)], policy: .after(next)))
            }
            return
        }
        // Scheduled public prompts: no network, login cookie or private widget cache.
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: Date())
        let entries = (0..<7).compactMap { offset -> GarcilogaLauncherEntry? in
            guard let date = calendar.date(byAdding: .day, value: offset, to: today) else { return nil }
            return GarcilogaLauncherEntry(date: date)
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }
}

private struct GarcilogaLauncherView: View {
    let entry: GarcilogaLauncherEntry

    private var dailyPrompt: String {
        let day = Calendar.current.ordinality(of: .day, in: .era, for: entry.date) ?? 0
        let tips: [String]
        switch Locale.current.languageCode ?? "es" {
        case "en":
            tips = ["Explain the next step.", "Set a measurable goal.", "Clarify a dependency."]
        case "pt":
            tips = ["Explique o próximo passo.", "Defina uma meta mensurável.", "Esclareça uma dependência."]
        case "fr":
            tips = ["Expliquez la suite.", "Fixez un objectif mesurable.", "Clarifiez une dépendance."]
        default:
            tips = ["Explica el siguiente paso.", "Define una meta medible.", "Aclara una dependencia."]
        }
        return tips[day % tips.count]
    }

    private func privateTitle(_ pending: Int) -> String {
        switch Locale.current.languageCode ?? "es" {
        case "en": return "\(pending) pending"
        case "pt": return "\(pending) pendentes"
        case "fr": return "\(pending) en attente"
        default: return "\(pending) pendientes"
        }
    }

    private func privateDetail(_ s: WidgetShared.Summary) -> String {
        switch Locale.current.languageCode ?? "es" {
        case "en": return "\(s.dueSoon) due this week · \(s.unreadNotices) unread"
        case "pt": return "\(s.dueSoon) vencem nesta semana · \(s.unreadNotices) não lidos"
        case "fr": return "\(s.dueSoon) cette semaine · \(s.unreadNotices) non lus"
        default: return "\(s.dueSoon) vencen esta semana · \(s.unreadNotices) sin leer"
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("GARCILOGA")
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .tracking(1.5)
                .foregroundColor(Color(red: 0.73, green: 0.94, blue: 0.82))
            Spacer(minLength: 0)
            if PrismaWidgetRoute.enabled && entry.summary != nil {
                Link("Prisma →", destination: PrismaWidgetRoute.launcher)
                    .font(.system(size: 14, weight: .semibold, design: .rounded))
                    .foregroundColor(.white)
            }
            if let summary = entry.summary {
                Text(privateTitle(summary.pendingAssignments))
                    .font(.system(size: 22, weight: .semibold, design: .rounded))
                    .foregroundColor(.white)
                Text(privateDetail(summary))
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(Color(red: 0.78, green: 0.89, blue: 0.83))
                    .minimumScaleFactor(0.8)
            } else {
            Text(dailyPrompt)
                .font(.system(size: 20, weight: .semibold, design: .rounded))
                .foregroundColor(.white)
                .minimumScaleFactor(0.75)
            Text("Abrir aplicación →")
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(Color(red: 0.78, green: 0.89, blue: 0.83))
            }
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Color(red: 7.0 / 255, green: 58.0 / 255, blue: 45.0 / 255))
        .widgetURL(URL(string: "garciloga://open"))
        .accessibilityElement(children: .combine)
        .accessibilityLabel(entry.summary.map { "Garciloga, \(privateTitle($0.pendingAssignments)), \(privateDetail($0))" } ?? "Garciloga, abrir aplicación")
    }
}

@main
struct GarcilogaLauncherWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "GarcilogaLauncher", provider: GarcilogaLauncherProvider()) { entry in
            GarcilogaLauncherView(entry: entry)
        }
        .configurationDisplayName("Garciloga")
        .description("Reto diario público o, si lo activas en el Centro móvil, solo tus conteos de pendientes.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
