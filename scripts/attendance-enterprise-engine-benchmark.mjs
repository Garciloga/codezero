// Synthetic local state-machine throughput. This script makes no network or database requests.
import assert from "node:assert/strict";
import { performance } from "node:perf_hooks";
import { replay } from "../lib/time-tracking/state-machine.ts";

const sequence = [
  { type: "CLOCK_IN" },
  { type: "BREAK_START", breakKind: "UNPAID_MEAL" },
  { type: "BREAK_END" },
  { type: "CLOCK_OUT" },
];
for (const employees of [800, 1000, 2000, 5000, 10000]) {
  const begin = performance.now();
  const cpuStart = process.cpuUsage();
  const dailyMs = [];
  let complete = 0;
  let failures = 0;
  for (let day = 0; day < 30; day++) {
    const start = performance.now();
    for (let employee = 0; employee < employees; employee++) {
      const result = replay("OUT_OF_SHIFT", sequence);
      if (result.state === "COMPLETED" && result.errors.length === 0) complete++;
      else failures++;
    }
    dailyMs.push(performance.now() - start);
  }
  assert.equal(complete, employees * 30);
  assert.equal(failures, 0);
  dailyMs.sort((a, b) => a - b);
  const percentile = p => Number(dailyMs[Math.ceil(p * dailyMs.length) - 1].toFixed(2));
  const cpu = process.cpuUsage(cpuStart);
  console.log(JSON.stringify({
    scope: "synthetic state-machine replay only",
    employees,
    sessions: complete,
    transitions: complete * sequence.length,
    failures,
    dayP50Ms: percentile(0.50),
    dayP95Ms: percentile(0.95),
    dayP99Ms: percentile(0.99),
    elapsedMs: Number((performance.now() - begin).toFixed(2)),
    cpuMs: Math.round((cpu.user + cpu.system) / 1000),
    processPeakRssKiB: process.resourceUsage().maxRSS,
  }));
}
