import test from "node:test";
import assert from "node:assert/strict";
import {
  profileInput,
  skillGaps,
  concierge,
  latestPreferences,
  CONNECTIONS,
} from "../lib/talent/candidate/model.ts";
import { isTalentFeatureEnabled } from "../lib/talent/core/flags.ts";
test("profile validates content and never accepts identity fields", () => {
  const input = {
    full_name: " Ana ",
    headline: " Backend ",
    skills: ["SQL", "SQL"],
    experience: [
      { role: "Dev", company: "Team", period: "2025", summary: "Evidence" },
    ],
    candidate_id: "forged",
    organization_id: "forged",
  };
  const saved = profileInput(input);
  assert.equal(saved.full_name, "Ana");
  assert.deepEqual(saved.skills, ["SQL"]);
  assert.equal("candidate_id" in saved, false);
  assert.throws(() => profileInput({ ...input, skills: ["x".repeat(81)] }));
  assert.throws(() => profileInput({ ...input, experience: [{}] }));
});
test("skill gaps are explicit comparisons of declared skills", () => {
  assert.deepEqual(
    skillGaps([" sql ", "Gestión"], ["SQL", "Gestión", "Python"]),
    ["Python"],
  );
  const advice = concierge(
    "interview",
    { title: "Backend", required_skills: ["SQL", "Python"] },
    ["SQL"],
  );
  assert.deepEqual(advice.gaps, ["Python"]);
  assert.match(advice.steps.join(" "), /STAR/);
  assert.match(advice.disclaimer, /no garantiza empleo/i);
  assert.equal(concierge("case", undefined, []).learning.length, 0);
});
test("connections default denied and revocation wins independently per scope", () => {
  assert.deepEqual(latestPreferences([]), {});
  const prefs = latestPreferences([
    { scope: "academy", granted: true, recorded_at: "2026-01-01" },
    { scope: "academy", granted: false, recorded_at: "2026-01-02" },
    { scope: "passport", granted: true, recorded_at: "2026-01-01" },
  ]);
  assert.equal(prefs.academy, false);
  assert.equal(prefs.passport, true);
  assert.equal(prefs.decisions, undefined);
  assert.deepEqual(Object.keys(CONNECTIONS).sort(), [
    "academy",
    "decisions",
    "passport",
  ]);
});
test("candidate portal flags default off and honor kill switch", () => {
  const flags = [
    { flag: "talent.core", enabled: true },
    { flag: "talent.candidate_portal", enabled: true },
  ];
  assert.equal(
    isTalentFeatureEnabled("talent.candidate_portal", {}, flags),
    false,
  );
  assert.equal(
    isTalentFeatureEnabled(
      "talent.candidate_portal",
      { TALENT_ENABLED: "1" },
      flags,
    ),
    true,
  );
  assert.equal(
    isTalentFeatureEnabled(
      "talent.candidate_portal",
      { TALENT_ENABLED: "1", TALENT_FLAGS_DISABLED: "talent.candidate_portal" },
      flags,
    ),
    false,
  );
});
