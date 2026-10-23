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
        completion(Timeline(entries: [GarcilogaLauncherEntry(date: Date())], policy: .never))
    }
}

private struct GarcilogaLauncherView: View {
    let entry: GarcilogaLauncherEntry

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("GARCILOGA")
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .tracking(1.5)
                .foregroundColor(Color(red: 0.73, green: 0.94, blue: 0.82))
            Spacer(minLength: 0)
            Text("Continúa tu\naprendizaje")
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
        .description("Acceso rápido a tus rutas de aprendizaje. Sin datos privados en la pantalla de inicio.")
        .supportedFamilies([.systemSmall, .systemMedium])
    }
}
