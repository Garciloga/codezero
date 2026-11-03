// Two real PostgreSQL sessions in an ephemeral, network-isolated container. No remote DB.
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  BASELINE_STUB,
  seedSql,
  users as u,
  ids,
  ORG_A,
  uuid,
} from "../../tests/fixtures/talent-foundation.mjs";
const env = { ...process.env };
for (const k of [
  "DOCKER_HOST",
  "DOCKER_CONTEXT",
  "DOCKER_TLS",
  "DOCKER_TLS_VERIFY",
  "DOCKER_CERT_PATH",
])
  delete env[k];
const name = "talent07-concurrency-" + process.pid;
const dockerArgs = ["--host=unix:///var/run/docker.sock"];
function docker(args, input) {
  const r = spawnSync("docker", [...dockerArgs, ...args], {
    env,
    input,
    encoding: "utf8",
    maxBuffer: 4e6,
  });
  if (r.status) throw Error(r.stderr || r.error?.message);
  return r.stdout.trim();
}
const psqlArgs = [
  "exec",
  "-i",
  name,
  "psql",
  "-U",
  "postgres",
  "-X",
  "-qAt",
  "-v",
  "ON_ERROR_STOP=1",
];
const sql = (s) => docker(psqlArgs, s);
const literal = (s) => "'" + String(s).replaceAll("'", "''") + "'";
const call = (actor, c) =>
  `select public.talent07_offer_command('${ORG_A}','${actor}',${literal(JSON.stringify(c))}::jsonb);`;
const cmd = (app, id, action, version, termsVersion, extra = {}) => ({
  offerId: id,
  applicationId: app,
  action,
  expectedVersion: version,
  termsVersion,
  requestId: crypto.randomUUID(),
  reason: "Explicit human QA action",
  ...extra,
});
function session(text, onLocked) {
  return new Promise((resolve) => {
    let stdout = "",
      stderr = "";
    const p = spawn("docker", [...dockerArgs, ...psqlArgs], { env });
    p.stdout.on("data", (b) => {
      stdout += b;
      if (stdout.includes("LOCKED") && onLocked) {
        const start = onLocked;
        onLocked = null;
        start();
      }
    });
    p.stderr.on("data", (b) => (stderr += b));
    p.on("close", (code) => resolve({ code, stdout, stderr }));
    p.stdin.end(text);
  });
}
async function race(app, first, second) {
  let b;
  const launched = new Promise((resolve) => {
    b = {
      start: () => {
        b.promise = session(`begin;set role service_role;${second}commit;`);
        resolve();
      },
    };
  });
  const a = session(
    `begin;select id from public.talent_applications where id='${app}' for update;\n\\echo LOCKED\nselect pg_sleep(0.3);set role service_role;${first}commit;`,
    () => b.start(),
  );
  await launched;
  return Promise.all([a, b.promise]);
}
let n = 800;
function application() {
  const cand = uuid(++n),
    app = uuid(++n);
  sql(`insert into public.talent_candidates(id,organization_id,full_name,email) values('${cand}','${ORG_A}','QA','${cand}@example.test');
 insert into talent_private.candidate_links values('${ORG_A}','${cand}','${u.candidateA}',now());
 insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version) values('${ORG_A}','${cand}','processing',true,'qa');
 insert into public.talent_applications(id,organization_id,vacancy_id,candidate_id) values('${app}','${ORG_A}','${ids.vacancyA}','${cand}');
 ${["screening", "interview", "shortlisted", "offer"].map((s) => `update public.talent_applications set stage='${s}' where id='${app}';`).join("\n")}`);
  return app;
}
function sent(app) {
  const id = uuid(++n),
    terms = {
      salary_cents: 4200000,
      currency: "MXN",
      start_date: "2027-01-01",
      expires_at: "2099-01-01T00:00:00Z",
      conditions: "QA",
      legal_version: "qa",
    };
  for (const [i, action] of [
    "revise",
    "review",
    "authorize",
    "publish",
  ].entries())
    sql(
      `set role service_role;${call(action === "authorize" ? u.ownerA : u.recruiterA, cmd(app, id, action, i, i ? 1 : 0, action === "revise" ? { terms } : {}))}`,
    );
  return id;
}
try {
  docker([
    "run",
    "--rm",
    "-d",
    "--name",
    name,
    "--network",
    "none",
    "--label",
    "com.garciloga.qa=talent07",
    "-e",
    "POSTGRES_HOST_AUTH_METHOD=trust",
    "postgres:17-alpine@sha256:266d3c257594e195b309ae9d1805e54c788f1d7b375f56bf6c367aac6c917e7b",
  ]);
  let ready = false;
  for (let i = 0; i < 100; i++) {
    try {
      assert.ok(
        docker(["logs", name]).includes("PostgreSQL init process complete"),
      );
      docker(["exec", name, "pg_isready", "-U", "postgres"]);
      ready = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 100));
    }
  }
  assert.ok(ready);
  sql(
    BASELINE_STUB +
      readFileSync(
        "supabase/migrations/20261105090000_talent_foundation.sql",
        "utf8",
      ) +
      seedSql() +
      readFileSync("scripts/talent-05/schema.sql", "utf8") +
      readFileSync("scripts/talent-07/schema.sql", "utf8"),
  );
  sql(
    `insert into public.talent_feature_flags(organization_id,flag,enabled) select '${ORG_A}',unnest(array['talent.core','talent.offers']),true;`,
  );
  let app = application(),
    a = sent(app),
    b = sent(app);
  let [one, two] = await race(
    app,
    call(u.candidateA, cmd(app, a, "accept", 4, 1)),
    call(u.candidateA, cmd(app, b, "accept", 4, 1)),
  );
  assert.equal(one.code, 0, one.stderr);
  assert.notEqual(two.code, 0);
  assert.match(two.stderr, /TALENT_IDEMPOTENCY_CONFLICT/);
  assert.equal(
    sql(
      `select count(*) from public.talent_offers where application_id='${app}' and status='accepted'`,
    ),
    "1",
  );
  console.log(
    "PASS two real sessions: competing offers cannot both be accepted",
  );
  app = application();
  a = sent(app);
  [one, two] = await race(
    app,
    call(u.candidateA, cmd(app, a, "accept", 4, 1)),
    call(u.recruiterA, cmd(app, a, "withdraw", 4, 1)),
  );
  assert.equal(one.code, 0, one.stderr);
  assert.notEqual(two.code, 0);
  assert.match(two.stderr, /TALENT_VERSION_CONFLICT/);
  console.log(
    "PASS acceptance wins lock before withdrawal; stale withdrawal cannot overwrite",
  );
  app = application();
  a = sent(app);
  [one, two] = await race(
    app,
    call(u.recruiterA, cmd(app, a, "withdraw", 4, 1)),
    call(u.candidateA, cmd(app, a, "accept", 4, 1)),
  );
  assert.equal(one.code, 0, one.stderr);
  assert.notEqual(two.code, 0);
  assert.match(two.stderr, /TALENT_VERSION_CONFLICT/);
  console.log(
    "PASS withdrawal wins lock before acceptance; stale acceptance cannot resurrect",
  );
  app = application();
  a = sent(app);
  sql(
    `update public.talent_offers set expires_at=clock_timestamp()+interval '0.15 second' where id='${a}'`,
  );
  [one, two] = await race(
    app,
    "select 1;",
    call(u.candidateA, cmd(app, a, "accept", 4, 1)),
  );
  assert.equal(two.code, 0, two.stderr);
  assert.match(two.stdout, /"status": "expired"/);
  assert.equal(
    sql(
      `select count(*) from public.talent07_accepted_outbox where offer_id='${a}'`,
    ),
    "0",
  );
  console.log(
    "PASS waiting acceptance checks clock after acquiring locks and expires without handoff",
  );
  app = application();
  a = sent(app);
  const c = cmd(app, a, "accept", 4, 1);
  [one, two] = await race(app, call(u.candidateA, c), call(u.candidateA, c));
  assert.equal(one.code, 0, one.stderr);
  assert.equal(two.code, 0, two.stderr);
  assert.equal(
    sql(
      `select count(*) from public.talent07_accepted_outbox where offer_id='${a}'`,
    ),
    "1",
  );
  console.log(
    "PASS identical concurrent retry returns committed response with one outbox event",
  );
  console.log(
    "PASS 5 two-session PostgreSQL 17 races; baseline/Auth fixtures, no Supabase certification",
  );
} finally {
  try {
    docker(["stop", name]);
  } catch {}
}
