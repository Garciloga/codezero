import { agentProductivity, creationHeatmap, volumeByChannel, type MetricTicket } from "../../../../lib/service360/advanced-metrics";
import styles from "../../workspace.module.css";

type Language = "es" | "en" | "pt" | "fr";
const COPY: Record<Language, { title: string; volume: string; heatmap: string; agents: string; manual: string; empty: string; resolved: string; unknown: string; note: string; days: string[] }> = {
  es: { title: "Operación detallada", volume: "Volumen por canal", heatmap: "Mapa de calor de entradas (UTC)", agents: "Tickets resueltos por agente", manual: "Manual", empty: "Sin datos en el periodo.", resolved: "resueltos", unknown: "Agente", note: "Calculado con los tickets del periodo seleccionado, hasta 2.000.", days: ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] },
  en: { title: "Detailed operations", volume: "Volume by channel", heatmap: "Incoming heat map (UTC)", agents: "Resolved tickets by agent", manual: "Manual", empty: "No data in this period.", resolved: "resolved", unknown: "Agent", note: "Computed from tickets in the selected period, up to 2,000.", days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] },
  pt: { title: "Operação detalhada", volume: "Volume por canal", heatmap: "Mapa de calor de entradas (UTC)", agents: "Tickets resolvidos por agente", manual: "Manual", empty: "Sem dados no período.", resolved: "resolvidos", unknown: "Agente", note: "Calculado com os tickets do período selecionado, até 2.000.", days: ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"] },
  fr: { title: "Opérations détaillées", volume: "Volume par canal", heatmap: "Carte de chaleur des entrées (UTC)", agents: "Tickets résolus par agent", manual: "Manuel", empty: "Aucune donnée sur la période.", resolved: "résolus", unknown: "Agent", note: "Calculé à partir des tickets de la période, jusqu'à 2 000.", days: ["Dim", "Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"] },
};

export default function Operations({ language, tickets, channelNames, agentNames }: {
  language: Language; tickets: MetricTicket[]; channelNames: Map<string, string>; agentNames: Map<string, string>;
}) {
  const t = COPY[language];
  const number = new Intl.NumberFormat(language);
  const volume = volumeByChannel(tickets);
  const heat = creationHeatmap(tickets);
  const agents = agentProductivity(tickets).slice(0, 10);
  return <section className={styles.panel} aria-labelledby="service360-operations">
    <h2 id="service360-operations">{t.title}</h2>
    <p>{t.note}</p>
    <div className={styles.metricGrid}>
      <div className={styles.panel}>
        <h3>{t.volume}</h3>
        {volume.length ? <ul>{volume.map(({ channel, count }) => <li key={channel}>
          {channel === "manual" ? t.manual : channelNames.get(channel) ?? channel} · {number.format(count)}</li>)}</ul> : <p>{t.empty}</p>}
      </div>
      <div className={styles.panel}>
        <h3>{t.agents}</h3>
        {agents.length ? <ol>{agents.map((agent) => <li key={agent.agentId}>
          {agentNames.get(agent.agentId) ?? t.unknown} · {number.format(agent.resolved)} {t.resolved}</li>)}</ol> : <p>{t.empty}</p>}
      </div>
    </div>
    <h3>{t.heatmap}</h3>
    {heat.sample ? <div style={{ overflowX: "auto" }}>
      <table className={styles.metricsTable} style={{ fontSize: "0.75rem" }}>
        <thead><tr><th scope="col" />{Array.from({ length: 24 }, (_, hour) => <th scope="col" key={hour}>{hour}</th>)}</tr></thead>
        <tbody>{heat.grid.map((row, day) => <tr key={day}>
          <th scope="row">{t.days[day]}</th>
          {row.map((count, hour) => <td key={hour} title={`${t.days[day]} ${hour}:00 · ${count}`}
            style={{ textAlign: "center", background: count ? `color-mix(in srgb, var(--accent, #4f46e5) ${Math.round(15 + 85 * count / heat.max)}%, transparent)` : undefined }}>
            {count || ""}</td>)}
        </tr>)}</tbody>
      </table>
    </div> : <p>{t.empty}</p>}
  </section>;
}
