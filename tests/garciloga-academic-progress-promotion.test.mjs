import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const promotion = read("docs/operations/drafts/academic-checkpoint-promotion-20261013.DRAFT.sql");
const rollback = read("docs/operations/drafts/academic-checkpoint-rollback-20261013.DRAFT.sql");
const canonical = read("supabase/local_qa_drafts/070_academic_progress_checkpoints.sql");
const runner = read("scripts/qa-full-foundation-postgres-ci.sh");
const marker = "-- Reading progress is explicitly NON-ACADEMIC:";

test("proposed migration is DDL-equivalent to tested local schema", () => {
 assert.ok(canonical.includes(marker) && promotion.includes(marker));
 assert.equal(promotion.slice(promotion.indexOf(marker)), canonical.slice(canonical.indexOf(marker)));
 for (const sql of [promotion, rollback]) {
  assert.match(sql, /garciloga\.qa_ci_disposable/);
  assert.match(sql, /garciloga\.checkpoint_release_rehearsal/);
  assert.match(sql, /current_database\(\) <> 'postgres'/);
 }
});

test("release DRAFT cannot be applied twice or run without disposable scope", () => {
 assert.match(promotion, /CHECKPOINT_PROMOTION_DISPOSABLE_ONLY/);
 assert.match(promotion, /to_regclass\('public\.academic_lesson_checkpoints'\) IS NOT NULL/);
 assert.doesNotMatch(promotion, /\bDROP\s+(?:TABLE|SCHEMA|DATABASE)\b/i);
 assert.doesNotMatch(promotion, /DELETE\s+FROM\s+public\./i);
 const migrations = readdirSync(new URL("../supabase/migrations/", import.meta.url));
 assert.ok(!migrations.some(f => /checkpoint.*promotion|academic_lesson_checkpoints/i.test(f)));
});

test("rollback fails closed on existing user data and cannot cascade", () => {
 assert.match(rollback, /CHECKPOINT_ROLLBACK_DISPOSABLE_ONLY/);
 assert.match(rollback, /CHECKPOINT_ROLLBACK_REJECTS_EXISTING_DATA/);
 assert.match(rollback, /EXISTS \(SELECT 1 FROM public\.academic_lesson_checkpoints LIMIT 1\)/);
 assert.match(rollback, /DROP FUNCTION public\.record_academic_lesson_checkpoint\(uuid,bigint,integer\)/);
 assert.match(rollback, /DROP TABLE public\.academic_lesson_checkpoints RESTRICT/);
 assert.doesNotMatch(rollback.replace(/^--.*$/gm, ""), /\bCASCADE\b/i);
 assert.doesNotMatch(rollback, /\b(?:TRUNCATE|DELETE FROM)\b/i);
 assert.doesNotMatch(rollback, /DROP TABLE public\.(?:lesson_progress|exam_attempts|certificates)/);
});

test("PG17 performs rollback data-loss gate and rebuild only in a disposable container", () => {
 assert.match(runner, /--network none/);
 assert.match(runner, /GARCILOGA_DISPOSABLE_PG_REHEARSAL/);
 for (const evidence of [
  "CHECKPOINT_ROLLBACK_WITH_DATA_ALLOWED",
  "CHECKPOINT_ROLLBACK_WITHOUT_GUARD_ALLOWED",
  "CHECKPOINT_PROMOTION_WITHOUT_GUARD_ALLOWED",
  "CHECKPOINT_PROMOTION_REPLAY_ALLOWED",
  "CHECKPOINT_RELEASE_REHEARSAL_INTEGRITY_FAILED",
  "ACADEMIC_CHECKPOINT_RELEASE_REHEARSAL"
 ]) assert.ok(runner.includes(evidence), evidence);
});
