import SwiftUI
import WidgetKit

// Public launcher only: no account identifiers, credentials or private progress.
private struct GarcilogaLauncherEntry: TimelineEntry {
    let date: Date
}

private struct GarcilogaLauncherProvider: TimelineProvider {
    func placeholder(in context: Context) -> GarcilogaLauncherEntry {
        GarcilogaLauncherEntry(date: Date())
    }

    func getSnapshot(in context: Context, completion: @escaping (GarcilogaLauncherEntry) -> Void) {
        completion(GarcilogaLauncherEntry(date: Date()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<GarcilogaLauncherEntry>) -> Void) {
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

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("GARCILOGA")
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .tracking(1.5)
                .foregroundColor(Color(red: 0.73, green: 0.94, blue: 0.82))
            Spacer(minLength: 0)
            Text(dailyPrompt)
                .font(.system(size: 20, weight: .semibold, design: .rounded))
                .foregroundColor(.white)
                .minimumScaleFactor(0.75)
            Text("Abrir aplicación →")
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(Color(red: 0.78, green: 0.89, blue: 0.83))
        }
        .padding(16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .background(Color(red: 7.0 / 255, green: 58.0 / 255, blue: 45.0 / 255))
        .widgetURL(URL(string: "garciloga://open"))
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Garciloga, abrir aplicación")
    }
}

@main
struct GarcilogaLauncherWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "GarcilogaLauncher", provider: GarcilogaLauncherProvider()) { entry in
            GarcilogaLauncherView(entry: entry)
        }
        .configurationDisplayName("Garciloga")
        .description("Reto diario de aprendizaje público. Abre Garciloga sin mostrar datos privados.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
