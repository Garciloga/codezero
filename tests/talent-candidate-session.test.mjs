import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { portalFixture, org } from "./fixtures/talent-candidate-portal.mjs";

const state = {};
globalThis.__talentCandidateSessionTest = state;
function db() {
  return {
    from(table) {
      const filters = [],
        updates = [];
      const query = {
        select() {
          return query;
        },
        eq(key, value) {
          filters.push([key, value]);
          return query;
        },
        in(key, value) {
          filters.push([key, value]);
          return query;
        },
        order() {
          return query;
        },
        limit() {
          return query;
        },
        range() {
          return query;
        },
        update(value) {
          updates.push(value);
          return query;
        },
        insert(value) {
          updates.push(value);
          return query;
        },
        maybeSingle() {
          query.single = true;
          return query;
        },
        then(resolve, reject) {
          return Promise.resolve()
            .then(() => {
              state.queries.push({ table, filters: [...filters], updates });
              let rows = state.tables[table] ?? [];
              for (const [key, value] of filters)
                rows = rows.filter((row) =>
                  Array.isArray(value)
                    ? value.includes(row[key])
                    : row[key] === value,
                );
              return {
                data: query.single ? (rows[0] ?? null) : rows,
                error: null,
              };
            })
            .then(resolve, reject);
        },
      };
      return query;
    },
  };
}
const mocks = {
  "server-only": "",
  "supabase-server": `export async function getServerUser(){return {data:{user:globalThis.__talentCandidateSessionTest.user}}} export async function createServerSupabase(){return globalThis.__talentCandidateSessionTest.db}`,
  admin: `export function createAdminSupabase(){return globalThis.__talentCandidateSessionTest.db}`,
  "rate-limit": `export async function consumeRateLimit(){return {allowed:true}}`,
  "workspace-sandbox": `export const isUuid=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)`,
};
async function load(entry) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    platform: "node",
    format: "esm",
    write: false,
    plugins: [
      {
        name: "session-dependencies",
        setup(b) {
          b.onResolve({ filter: /.*/ }, (args) => {
            const name = args.path.split("/").at(-1);
            if (name in mocks) return { path: name, namespace: "mock" };
          });
          b.onLoad({ filter: /.*/, namespace: "mock" }, (args) => ({
            contents: mocks[args.path],
            loader: "js",
          }));
        },
      },
    ],
  });
  return import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString("base64")}`
  );
}
function reset() {
  const f = portalFixture(),
    user = "00000000-0000-4000-8000-000000000015",
    other = "00000000-0000-4000-8000-000000000122";
  Object.assign(state, {
    db: db(),
    queries: [],
    user: { id: user, email_confirmed_at: "2026-11-01" },
    tables: {
      profiles: [{ id: user, status: "active" }],
      talent_feature_flags: [
        { organization_id: org, flag: "talent.core", enabled: true },
        {
          organization_id: org,
          flag: "talent.candidate_portal",
          enabled: true,
        },
      ],
      talent_candidate_profiles: [
        { ...f.profile, organization_id: org, user_id: user },
      ],
      talent_candidate_vacancies: [
        { ...f.vacancies[0], organization_id: org, published: true },
        {
          ...f.vacancies[0],
          vacancy_id: "draft",
          organization_id: org,
          published: false,
        },
      ],
      talent_applications: [
        {
          id: "own-app",
          organization_id: org,
          candidate_id: f.profile.candidate_id,
          // Vacancies are now scoped to the candidate's own applications.
          vacancy_id: f.vacancies[0].vacancy_id,
        },
        { id: "other-app", organization_id: org, candidate_id: other },
      ],
      talent_interviews: [
        {
          id: "own-interview",
          organization_id: org,
          application_id: "own-app",
        },
        {
          id: "other-interview",
          organization_id: org,
          application_id: "other-app",
        },
      ],
      talent_candidate_documents: [
        {
          id: "own-doc",
          organization_id: org,
          candidate_id: f.profile.candidate_id,
        },
        { id: "other-doc", organization_id: org, candidate_id: other },
      ],
    },
  });
}
test("verified sessions, flags and candidate-specific filtering guard page and API", async () => {
  const old = process.env.TALENT_ENABLED;
  process.env.TALENT_ENABLED = "1";
  try {
    const server = await load("lib/talent/candidate/server.ts"),
      route = await load("app/api/talent/candidate/[organizationId]/route.ts");
    reset();
    state.user = null;
    await assert.rejects(server.candidateContext(org), /TALENT_FORBIDDEN/);
    reset();
    state.user.email_confirmed_at = null;
    await assert.rejects(server.candidateContext(org), /TALENT_FORBIDDEN/);
    reset();
    state.tables.profiles[0].status = "suspended";
    await assert.rejects(server.candidateContext(org), /TALENT_FORBIDDEN/);
    reset();
    state.tables.talent_feature_flags[1].enabled = false;
    await assert.rejects(server.candidateContext(org), /TALENT_DISABLED/);
    reset();
    process.env.TALENT_ENABLED = "0";
    await assert.rejects(server.candidateContext(org), /TALENT_DISABLED/);
    assert.equal(state.queries.length, 0);
    process.env.TALENT_ENABLED = "1";
    reset();
    const data = await server.portalData(await server.candidateContext(org));
    assert.deepEqual(
      data.applications.map((a) => a.id),
      ["own-app"],
    );
    assert.deepEqual(
      data.interviews.map((a) => a.id),
      ["own-interview"],
    );
    assert.deepEqual(
      data.documents.map((a) => a.id),
      ["own-doc"],
    );
    assert.equal(data.vacancies.length, 1);
    assert.ok(data.vacancies.every((v) => v.vacancy_id !== "draft"), "draft vacancy must stay hidden");
    // This client intentionally does NOT emulate RLS: explicit scoping protects even a candidate who also has staff permissions.
    const context = { params: Promise.resolve({ organizationId: org }) };
    reset();
    const denied = await route.POST(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { origin: "https://foreign.test" },
      }),
      context,
    );
    assert.equal(denied.status, 403);
    assert.equal(state.queries.length, 0);
    reset();
    state.user = null;
    assert.equal(
      (await route.GET(new Request("http://localhost/api"), context)).status,
      403,
    );
    reset();
    const exported = await route.GET(
      new Request("http://localhost/api?export=1"),
      context,
    );
    assert.equal(exported.status, 200);
    assert.equal(exported.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(
      (await exported.json()).documents.map((d) => d.id),
      ["own-doc"],
    );
    reset();
    const form = new FormData();
    form.set("operation", "apply");
    form.set(
      "payload",
      JSON.stringify({
        vacancy_id: portalFixture().vacancies[0].vacancy_id,
        processing: false,
        sharing: true,
      }),
    );
    const withoutConsent = await route.POST(
      new Request("http://localhost/api", {
        method: "POST",
        headers: { origin: "http://localhost" },
        body: form,
      }),
      context,
    );
    assert.equal(withoutConsent.status, 410, "public job-board apply is permanently blocked");
    assert.equal((await withoutConsent.json()).error, "TALENT_JOB_BOARD_REMOVED");
    console.log(
      "PASS verified / unconfirmed / suspended / flags / own data with dual roles / CSRF / export / job-board endpoint retired",
    );
  } finally {
    if (old === undefined) delete process.env.TALENT_ENABLED;
    else process.env.TALENT_ENABLED = old;
    delete globalThis.__talentCandidateSessionTest;
  }
});
