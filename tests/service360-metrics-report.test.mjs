import assert from "node:assert/strict";
import test from "node:test";
import { metricsReportCsv } from "../lib/service360/metrics-report.ts";

test("metrics CSV preserves both summaries, daily UTC data, missing averages, and zero measurements", () => {
  const current = {
    periodStart: "2026-12-02T12:00:00+01:00",
    periodEnd: "2026-12-03T11:00:00Z",
    firstResponse: { minutes: 0, sample: 1, eligible: 2 },
    resolution: { minutes: null, sample: 0 },
    sla: { percent: null, sample: 0, met: 0, breached: 0 },
    csat: { percent: 75, sample: 4, satisfied: 3 },
  };
  const previous = {
    periodStart: "2026-12-01T11:00:00Z",
    periodEnd: current.periodStart,
    firstResponse: { minutes: null, sample: 0, eligible: 1 },
    resolution: { minutes: 22.5, sample: 3 },
    sla: { percent: 0, sample: 2, met: 0, breached: 2 },
  };
  const csv = metricsReportCsv({ current, previous, history: [current] }, "", "manual");
  assert.equal(csv[0], "\ufeff");
  assert.deepEqual(csv.slice(1).trimEnd().split("\r\n"), [
    '"scope","start_utc","end_utc","brand_id","channel_id","frt_minutes","frt_sample","frt_eligible","ttr_minutes","ttr_sample","sla_percent","sla_sample","sla_met","sla_breached","csat_percent","csat_sample","csat_satisfied"',
    '"current","2026-12-02T11:00:00.000Z","2026-12-03T11:00:00.000Z","all","manual","0","1","2","","0","","0","0","0","75","4","3"',
    '"previous","2026-12-01T11:00:00.000Z","2026-12-02T11:00:00.000Z","all","manual","","0","1","22.5","3","0","2","0","2","","0","0"',
    '"day","2026-12-02T11:00:00.000Z","2026-12-03T11:00:00.000Z","all","manual","0","1","2","","0","","0","0","0","75","4","3"',
  ]);
});
