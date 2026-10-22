import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { impact, methodText, parseStudyForm } from "../lib/impact-study.ts";

const m = (cohort, period, mean, n = 40) => ({ cohort, period, mean, sample_size: n });
const study = { metric: "Tiempo de resolución", unit: "horas", better: "lower", training_cost: 10000, value_per_unit: 200, currency: "MXN" };

test("before/after when there is no comparison group, with its caveat", () => {
  const r = impact(study, [m("trained", "baseline", 10), m("trained", "after", 8)]);
  assert.equal(r.method, "before_after"); assert.equal(r.improvement, 2); assert.equal(r.percent, 20);
  assert.equal(r.benefit, 2 * 200 * 40); assert.equal(r.roi, 60);
  assert.ok(r.caveats.some(c => c.includes("Sin grupo de comparación")));
});

test("difference in differences subtracts the comparison trend", () => {
  const r = impact(study, [m("trained", "baseline", 10), m("trained", "after", 8), m("comparison", "baseline", 10), m("comparison", "after", 9)]);
  assert.equal(r.method, "difference_in_differences"); assert.equal(r.improvement, 1);
  assert.ok(!r.caveats.some(c => c.includes("Sin grupo de comparación")));
  assert.match(methodText(study, r), /\(posterior − base del grupo formado\) − \(posterior − base del grupo de comparación\) = -2 − -1 = -1 horas/);
});

test("higher-is-better keeps the sign; small samples warn; ROI needs both inputs", () => {
  const up = { ...study, better: "higher", value_per_unit: null };
  const r = impact(up, [m("trained", "baseline", 50, 5), m("trained", "after", 60, 5)]);
  assert.equal(r.improvement, 10); assert.equal(r.benefit, null); assert.equal(r.roi, null);
  assert.ok(r.caveats.some(c => c.includes("menos de 10")));
  assert.equal(impact(study, [m("trained", "baseline", 10)]).ready, false);
  assert.ok(impact(study, [m("trained", "baseline", 10), m("trained", "after", 8)]).caveats.some(c => c.includes("Correlación no es causalidad")));
});

test("form validation and no personal data in the schema", () => {
  const ok = parseStudyForm({ name: "Soporte Q4", metric: "Tiempo de resolución", unit: "horas", better: "lower", baseline_label: "Ago–sep", after_label: "Nov–dic", training_cost: "10000", value_per_unit: "", currency: "mxn" });
  assert.equal(ok.currency, "MXN"); assert.equal(ok.value_per_unit, "");
  assert.equal(parseStudyForm({ ...ok, training_cost: "-1" }), null);
  const sql = readFileSync("supabase/migrations/20261024180000_impact_studies.sql", "utf8");
  assert.doesNotMatch(sql.replace(/--[^\n]*/g, ""), /user_id/);
  assert.match(sql, /codezero_private\.is_org_admin\(p_org,p_actor\)/);
  assert.match(sql, /revoke all on public\.impact_studies,public\.impact_measurements from public,anon,authenticated/);
});
