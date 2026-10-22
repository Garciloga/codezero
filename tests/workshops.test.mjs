import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { exerciseOpen, parseResources, parseWorkshop, participationEvidence, workshopTransition } from "../lib/workshops.ts";

const sql = readFileSync("supabase/migrations/20261024120000_guided_workshops.sql", "utf8");
const now = Date.parse("2026-11-01T12:00:00Z");
const base = { slug: "primer-taller", title: "Primer taller", description: "Una sesión guiada para practicar el primer contacto.", exercise: "Escribe el mensaje de bienvenida para un cliente nuevo.", starts_at: "2026-11-05T17:00-06:00", duration_minutes: "60", capacity: "25", meeting_url: "https://meet.example.com/abc", resources: "Guía | https://example.com/guia" };

test("workshop input is validated and normalized", () => {
  const w = parseWorkshop(base, now);
  assert.equal(w.starts_at, "2026-11-05T23:00:00.000Z"); assert.equal(w.capacity, 25);
  assert.deepEqual(w.resources, [{ label: "Guía", url: "https://example.com/guia" }]);
  assert.equal(parseWorkshop({ ...base, starts_at: "2026-10-01T10:00Z" }, now), null);
  assert.equal(parseWorkshop({ ...base, meeting_url: "http://x.com" }, now), null);
  assert.equal(parseWorkshop({ ...base, capacity: "0" }, now), null);
  assert.equal(parseResources("Guía | javascript:alert(1)"), null);
});

test("evidence needs facilitator-confirmed attendance and the exercise", () => {
  assert.equal(participationEvidence(null), "none");
  assert.equal(participationEvidence({ registered: true, attendance: "pending", submitted: false }), "registered");
  assert.equal(participationEvidence({ registered: true, attendance: "attended", submitted: false }), "partial");
  assert.equal(participationEvidence({ registered: true, attendance: "attended", submitted: true }), "complete");
  assert.equal(exerciseOpen("2026-11-01T11:00:00Z", now), true);
  assert.equal(exerciseOpen("2026-11-02T11:00:00Z", now), false);
  assert.equal(exerciseOpen("2026-10-20T11:00:00Z", now), false);
});

test("state transitions are explicit", () => {
  assert.equal(workshopTransition("draft", "publish"), "published");
  assert.equal(workshopTransition("published", "close"), "closed");
  assert.equal(workshopTransition("closed", "publish"), null);
});

test("database enforces capacity, idempotency, self-confirmation and hides the meeting link", () => {
  assert.match(sql, /for update/); assert.match(sql, /raise exception 'FULL'/);
  assert.match(sql, /on conflict\(workshop_id,user_id\) do update set cancelled_at=null/);
  assert.match(sql, /raise exception 'SELF_CONFIRMATION'/);
  assert.match(sql, /w\.facilitator_id<>p_actor/);
  assert.match(sql, /interval '7 days'/);
  const grant = sql.match(/grant select\(([^)]+)\) on public\.workshops to authenticated/);
  assert.ok(grant && !grant[1].includes("meeting_url"));
  assert.doesNotMatch(sql, /grant select on public\.workshops,/);
});

test("learner route takes identity from the session; link is read server-side only for registrants", () => {
  const route = readFileSync("app/api/workshops/route.ts", "utf8");
  assert.match(route, /p_user:session\.user\.id/);
  assert.doesNotMatch(route, /form\.get\('user_id'\)/);
  const page = readFileSync("app/workshops/page.tsx", "utf8");
  assert.doesNotMatch(page.match(/session\.supabase\.from\('workshops'\)\.select\('([^']+)'/)[1], /meeting_url/);
  assert.match(page, /p&&!p\.cancelled_at&&now>=s-15\*60000/);
});
