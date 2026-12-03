import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gapLearningSuggestions, courseAssignmentHref } from "../lib/perf/gap-learning.ts";

test("suggests up to 3 assignable competencies with gap >= 0.5, largest first, emphasis by size", () => {
  const out = gapLearningSuggestions([
    { competency_key: "planning", gap: 0.4 }, { competency_key: "data", gap: 1.7 },
    { competency_key: "communication", gap: 1.0 }, { competency_key: "unknown_key", gap: 3 },
    { competency_key: "negotiation", gap: 0.5 }, { competency_key: "technical", gap: 0.9 }, { competency_key: "diagnosis", gap: null },
  ]);
  assert.deepEqual(out, [
    { competency: "data", gap: 1.7, emphasis: "intensive" },
    { competency: "communication", gap: 1, emphasis: "focused" },
    { competency: "technical", gap: 0.9, emphasis: "base" },
  ]);
  assert.deepEqual(gapLearningSuggestions([{ competency_key: "data", gap: -1 }]), []);
});

test("link carries only competency, emphasis and person id", () => {
  const h = courseAssignmentHref("org-1", "user-2", { competency: "data", gap: 1.7, emphasis: "intensive" });
  assert.equal(h, "/teams/org-1/courses?competencia=data&intensidad=intensive&persona=user-2");
});

test("suggestions never read attendance, absences, address or private profile data", () => {
  const src = readFileSync(new URL("../lib/perf/gap-learning.ts", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  for (const banned of ["leave", "absence", "ausencia", "attendance", "tt_", "address", "domicilio", "screening", "supabase"])
    assert.equal(src.toLowerCase().includes(banned), false, banned);
  const page = readFileSync(new URL("../app/teams/[organizationId]/courses/page.tsx", import.meta.url), "utf8");
  assert.ok(page.includes("c.people.some(p=>p.user_id===q.persona)"), "prefill limited to people the manager already sees");
});
