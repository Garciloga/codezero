import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";

const { outputFiles } = await build({
  entryPoints: ["lib/time-tracking/overtime-metrics.ts"],
  bundle: true, platform: "node", format: "esm", write: false,
  plugins: [{
    name: "overtime-fixtures",
    setup(plugin) {
      plugin.onResolve({ filter: /^(server-only|\.\/server|\.\.\/admin|\.\.\/leave\/engine)$/ },
        args => ({ path: args.path, namespace: "fixture" }));
      plugin.onLoad({ filter: /.*/, namespace: "fixture" }, ({ path }) => ({ contents: {
        "./server": 'export const weekStartOf=()=> "2026-11-23";',
        "../leave/engine": 'export const dateInZone=()=> "2026-11-26";',
      }[path] ?? "" }));
    },
  }],
});
const { loadOvertimeMetrics } = await import("data:text/javascript;base64," + Buffer.from(outputFiles[0].text).toString("base64"));

function fixture({ isAdmin = false, clipped = false } = {}) {
  const calls = [];
  const data = {
    tt_organization_settings: { week_starts_on: 1 },
    tt_approval_settings: {},
    organization_memberships: [{ user_id: "direct" }],
    tt_employees: [{ id: "a", display_name: "A", user_id: "direct" }, { id: "b", display_name: "B", user_id: "other" }],
    tt_calculated_timecards: [{ employee_id: "a", overtime_minutes: 20 }, { employee_id: "b", overtime_minutes: 30 }],
    tt_overtime_requests: [],
  };
  const admin = { from(table) {
    assert.ok(Object.hasOwn(data, table));
    const eq = {}, filters = {};
    const query = {
      select: () => query,
      eq: (key, value) => { eq[key] = value; return query; },
      in: (key, values) => { filters[key] = values; return query; },
      gte: () => query,
      lt: () => query,
      maybeSingle: async () => ({ data: data[table] }),
      limit: async () => {
        assert.equal(eq.organization_id, "org");
        calls.push({ table, eq, filters });
        const rows = data[table].filter(row => Object.entries(filters).every(([key, values]) => values.includes(row[key])));
        return { data: rows, count: rows.length + Number(clipped && table === "tt_calculated_timecards") };
      },
    };
    return query;
  }};
  return { actor: { admin, org: "org", isAdmin, userId: "manager" }, calls };
}

test("supervisors only load their own and active direct reports' overtime", async () => {
  const { actor, calls } = fixture();
  const result = await loadOvertimeMetrics(actor,"UTC");
  assert.deepEqual(result.items.map(item => item.employeeId), ["a"]);
  assert.deepEqual(calls[0].eq, { organization_id: "org", reports_to: "manager", active: true });
  for (const table of ["tt_calculated_timecards","tt_overtime_requests"]) {
    assert.deepEqual(calls.find(call => call.table === table).filters.employee_id, ["a"]);
  }
});

test("organization admins retain organization-wide metrics and a truncated query fails closed", async () => {
  const { actor, calls } = fixture({ isAdmin: true });
  const result = await loadOvertimeMetrics(actor,"UTC");
  assert.deepEqual(result.items.map(item => item.employeeId), ["b","a"]);
  assert.equal(calls.some(call => call.table === "organization_memberships"), false);
  await assert.rejects(loadOvertimeMetrics(fixture({ clipped: true }).actor,"UTC"),/OVERTIME_METRICS_UNAVAILABLE/);
});
