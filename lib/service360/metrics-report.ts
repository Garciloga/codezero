import { csvCell } from "../team-report.ts";

export type PeriodMetrics = {
  periodStart: string;
  periodEnd: string;
  firstResponse: { minutes: number | null; sample: number; eligible: number };
  resolution: { minutes: number | null; sample: number };
  csat?: { percent: number | null; sample: number; satisfied: number };
  sla: { percent: number | null; sample: number; met: number; breached: number };
};

export type MetricsReport = {
  current: PeriodMetrics;
  previous: PeriodMetrics;
  history: PeriodMetrics[];
};

export function metricsReportCsv(report: MetricsReport, brand: string, channel: string): string {
  const rows: unknown[][] = [[
    "scope", "start_utc", "end_utc", "brand_id", "channel_id",
    "frt_minutes", "frt_sample", "frt_eligible", "ttr_minutes", "ttr_sample",
    "sla_percent", "sla_sample", "sla_met", "sla_breached", "csat_percent", "csat_sample", "csat_satisfied",
  ]];
  const periods = [
    { scope: "current", data: report.current },
    { scope: "previous", data: report.previous },
    ...report.history.map((data) => ({ scope: "day", data })),
  ];
  for (const { scope, data } of periods) {
    rows.push([
      scope, new Date(data.periodStart).toISOString(), new Date(data.periodEnd).toISOString(),
      brand || "all", channel || "all",
      data.firstResponse.minutes, data.firstResponse.sample, data.firstResponse.eligible,
      data.resolution.minutes, data.resolution.sample,
      data.sla.percent, data.sla.sample, data.sla.met, data.sla.breached,
      data.csat?.percent ?? null, data.csat?.sample ?? 0, data.csat?.satisfied ?? 0,
    ]);
  }
  return "\ufeff" + rows.map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
