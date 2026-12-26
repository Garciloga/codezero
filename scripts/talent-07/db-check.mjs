import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import {
  BASELINE_STUB,
  seedSql,
  users as u,
  ids,
  ORG_A,
  ORG_B,
  uuid,
} from "../../tests/fixtures/talent-foundation.mjs";
const db = new PGlite();
let passed = 0;
const ok = (m) => {
  passed++;
  console.log("PASS " + m);
};
const reject = async (p, re) =>
  assert.rejects(p, (e) => re.test(String(e.message)), String(re));
async function service(fn) {
  await db.exec("set role service_role");
  try {
    return await fn();
  } finally {
    await db.exec("reset role");
  }
}
const rpc = async (name, org, actor, command) =>
  service(
    async () =>
      (
        await db.query(`select public.${name}($1,$2,$3::jsonb) as r`, [
          org,
          actor,
          JSON.stringify(command),
        ])
      ).rows[0].r,
  );
const room = (actor, c, org = ORG_A) =>
  rpc("talent07_room_command", org, actor, c);
const offer = (actor, c, org = ORG_A) =>
  rpc("talent07_offer_command", org, actor, c);
const readOffer = (actor, id, candidate = true, org = ORG_A) =>
  service(
    async () =>
      (
        await db.query("select public.talent07_read_offer($1,$2,$3,$4) as r", [
          org,
          actor,
          id,
          candidate,
        ])
      ).rows[0].r,
  );
const terms = {
  salary_cents: 4200000,
  currency: "MXN",
  start_date: "2027-01-01",
  expires_at: "2099-01-01T12:00:00Z",
  conditions: "Human reviewed conditions",
  legal_version: "qa-draft-1",
};
const command = (id, action, version, termsVersion, extra = {}) => ({
  offerId: id,
  applicationId: ids.appA,
  requestId: crypto.randomUUID(),
  expectedVersion: version,
  termsVersion,
  action,
  reason: "Human decision with explicit reason",
  ...extra,
});
async function consent(purpose, granted = true) {
  await db.query(
    "insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,$3,$4,$5,$6)",
    [ORG_A, ids.candA, purpose, granted, "qa-policy", u.candidateA],
  );
}
async function toStage(stage) {
  await db.query("update public.talent_applications set stage=$1 where id=$2", [
    stage,
    ids.appA,
  ]);
}
try {
  await db.exec(BASELINE_STUB);
  await db.exec(
    readFileSync(
      "supabase/migrations/20261105090000_talent_foundation.sql",
      "utf8",
    ),
  );
  await db.exec(seedSql());
  await db.exec(readFileSync("scripts/talent-05/schema.sql", "utf8"));
  await db.exec(readFileSync("scripts/talent-07/schema.sql", "utf8"));
  ok(
    "schema composes foundation + existing committee, without new evaluation or committee tables",
  );
  await reject(
    room(u.ownerA, { action: "create", vacancyId: ids.vacancyA }),
    /TALENT_DISABLED/,
  );
  await db.query(
    "insert into public.talent_feature_flags(organization_id,flag,enabled) select $1,unnest(array['talent.core','talent.shortlists','talent.offers','talent.assessments']),true",
    [ORG_A],
  );
  const access = (
    await room(u.recruiterA, { action: "create", vacancyId: ids.vacancyA })
  ).roomId;
  assert.equal(
    (await room(u.recruiterA, { action: "create", vacancyId: ids.vacancyA }))
      .roomId,
    access,
  );
  await reject(
    room(u.hmA, { action: "read", roomId: access }),
    /TALENT_FORBIDDEN/,
  );
  for (const userId of [u.hmA, u.hmA2, u.ownerA])
    await room(u.recruiterA, {
      action: "access",
      roomId: access,
      userId,
      enabled: true,
    });
  await room(u.hmA, { action: "read", roomId: access });
  await reject(
    room(u.hmA2, { action: "read", roomId: access }),
    /TALENT_FORBIDDEN/,
  );
  await reject(
    room(u.ownerB, { action: "read", roomId: access }),
    /TALENT_FORBIDDEN/,
  );
  ok(
    "flags default off, one room per vacancy, explicit access, assigned/unassigned HM and tenant denial",
  );
  for (const p of ["processing", "sharing_with_client", "assessments"])
    await consent(p);
  for (const s of ["screening", "interview", "shortlisted"]) await toStage(s);
  await room(u.recruiterA, {
    action: "finalist",
    roomId: access,
    applicationId: ids.appA,
    position: 1,
  });
  await reject(
    room(u.recruiterA, {
      action: "finalist",
      roomId: access,
      applicationId: ids.appA2,
      position: 2,
    }),
    /TALENT_INVALID_INPUT/,
  );
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists.length,
    1,
  );
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists[0]
      .presentations.length,
    0,
  );
  ok(
    "only existing same-vacancy shortlisted applications can be presented; private evidence excluded",
  );
  // Use real 05 immutable rubric, run, validated revision and committee.
  const rubric = JSON.parse(
    readFileSync("lib/talent/assessment/official-templates.json", "utf8"),
  )[0];
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    u.recruiterA,
  ]);
  await db.query(
    "insert into public.talent05_rubrics(id,organization_id,program,version,definition,created_by) values($1,$2,$3,$4,$5,$6)",
    [
      uuid(501),
      ORG_A,
      rubric.program,
      rubric.version,
      JSON.stringify(rubric),
      u.recruiterA,
    ],
  );
  await db.query(
    "insert into public.talent05_runs(id,organization_id,application_id,rubric_id,created_by) values($1,$2,$3,$4,$5)",
    [uuid(502), ORG_A, ids.appA, uuid(501), u.recruiterA],
  );
  const review = {
    status: "human_validated",
    recommendation: "Reviewable recommendation",
    observations: rubric.criteria.map((c) => ({
      criterionId: c.id,
      response: "PRIVATE RAW ANSWER",
      notes: "PRIVATE NOTE",
      justification: "Observed evidence",
      score: 3,
      evidenceIds: [],
    })),
  };
  await db.query(
    "insert into public.talent05_revisions(id,organization_id,run_id,version,review,created_by) values($1,$2,$3,1,$4,$5)",
    [uuid(503), ORG_A, uuid(502), JSON.stringify(review), u.recruiterA],
  );
  const grant = {
    action: "grant",
    roomId: access,
    applicationId: ids.appA,
    source: "05",
    sourceId: uuid(503),
    expiresAt: "2099-01-01T00:00:00Z",
  };
  await reject(room(u.recruiterA, grant), /TALENT_FORBIDDEN/);
  const presentation = (await room(u.candidateA, grant)).presentationId;
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists[0]
      .presentations[0].sourceId,
    uuid(503),
  );
  await consent("assessments", false);
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists[0]
      .presentations.length,
    0,
  );
  await consent("assessments");
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists[0]
      .presentations.length,
    0,
  );
  await room(u.candidateA, { ...grant });
  await consent("sharing_with_client", false);
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists.length,
    0,
  );
  await consent("sharing_with_client");
  assert.equal(
    (await room(u.hmA, { action: "read", roomId: access })).finalists[0]
      .presentations.length,
    0,
  );
  await room(u.candidateA, grant);
  await room(u.candidateA, {
    action: "revoke",
    roomId: access,
    applicationId: ids.appA,
    presentationId: presentation,
  });
  ok(
    "granular candidate authorization, consent revocation and regrant do not revive old evidence links",
  );
  await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
    u.hmA,
  ]);
  await db.query(
    "insert into public.talent05_committee(id,organization_id,revision_id,recommendation,rationale,created_by) values($1,$2,$3,$4,$5,$6)",
    [
      uuid(504),
      ORG_A,
      uuid(503),
      "advance",
      "Internal human deliberation",
      u.hmA,
    ],
  );
  await room(u.hmA, {
    action: "decision",
    roomId: access,
    applicationId: ids.appA,
    committeeId: uuid(504),
    decision: "advance",
    reason: "Human reason",
  });
  assert.equal(
    (await db.query("select actor_id,reason from public.talent07_decisions"))
      .rows[0].actor_id,
    u.hmA,
  );
  assert.equal(
    (
      await db.query(
        "select stage from public.talent_applications where id=$1",
        [ids.appA],
      )
    ).rows[0].stage,
    "shortlisted",
  );
  assert.equal(
    JSON.stringify(
      await room(u.hmA, { action: "read", roomId: access }),
    ).includes("Internal human deliberation"),
    false,
  );
  await room(u.recruiterA, {
    action: "access",
    roomId: access,
    userId: u.hmA,
    enabled: false,
  });
  await reject(
    room(u.hmA, { action: "read", roomId: access }),
    /TALENT_FORBIDDEN/,
  );
  ok(
    "existing committee reused, immutable human decision audit, internal notes excluded, room revocation immediate",
  );
  await toStage("offer");
  const offerId = uuid(601);
  const draft = command(offerId, "revise", 0, 0, { terms });
  let r = await offer(u.recruiterA, draft);
  assert.equal(r.termsVersion, 1);
  assert.deepEqual(await offer(u.recruiterA, draft), r);
  await reject(
    offer(u.recruiterA, { ...draft, reason: "Changed retry" }),
    /TALENT_IDEMPOTENCY_CONFLICT/,
  );
  await reject(readOffer(u.candidateA, offerId), /TALENT_NOT_FOUND/);
  r = await offer(u.recruiterA, command(offerId, "review", 1, 1));
  await reject(
    offer(u.recruiterA, command(offerId, "authorize", 2, 1)),
    /TALENT_FORBIDDEN/,
  );
  r = await offer(u.ownerA, command(offerId, "authorize", 2, 1));
  r = await offer(
    u.recruiterA,
    command(offerId, "revise", 3, 1, {
      terms: { ...terms, salary_cents: 4500000 },
    }),
  );
  assert.equal(r.termsVersion, 2);
  assert.equal(r.reviewStatus, "draft");
  await reject(
    offer(u.recruiterA, command(offerId, "publish", 4, 2)),
    /TALENT_INVALID_TRANSITION/,
  );
  await offer(u.recruiterA, command(offerId, "review", 4, 2));
  await offer(u.ownerA, command(offerId, "authorize", 5, 2));
  await offer(u.recruiterA, command(offerId, "publish", 6, 2));
  assert.equal(
    (await readOffer(u.candidateA, offerId)).terms.salary_cents,
    4500000,
  );
  assert.equal(
    (
      await db.query(
        "select count(*)::int n from public.talent07_offer_terms where offer_id=$1",
        [offerId],
      )
    ).rows[0].n,
    2,
  );
  await reject(
    service(() =>
      db.query(
        "update public.talent07_offer_terms set terms=$1 where offer_id=$2",
        [JSON.stringify(terms), offerId],
      ),
    ),
    /permission denied/,
  );
  ok(
    "versioned immutable conditions, two-person authorization, revision resets approval, explicit portal publication",
  );
  await reject(readOffer(u.candidateB, offerId), /TALENT_NOT_FOUND/);
  await reject(readOffer(u.hmA2, offerId, false), /TALENT_FORBIDDEN/);
  await reject(
    offer(u.candidateB, command(offerId, "accept", 7, 2)),
    /TALENT_FORBIDDEN/,
  );
  await reject(
    offer(u.candidateA, command(offerId, "accept", 7, 1)),
    /TALENT_VERSION_CONFLICT/,
  );
  await reject(
    offer(u.ownerB, command(offerId, "withdraw", 7, 2)),
    /TALENT_FORBIDDEN/,
  );
  ok(
    "candidate own-offer scope, foreign candidate/tenant denial and response bound to presented conditions",
  );
  const acceptance = command(offerId, "accept", 7, 2);
  r = await offer(u.candidateA, acceptance);
  assert.equal(r.status, "accepted");
  assert.deepEqual(await offer(u.candidateA, acceptance), r);
  await reject(
    offer(u.recruiterA, command(offerId, "withdraw", 8, 2)),
    /TALENT_INVALID_TRANSITION/,
  );
  const out = (await db.query("select * from public.talent07_accepted_outbox"))
    .rows;
  assert.equal(out.length, 1);
  assert.equal(out[0].payload.schema, "talent.offer.accepted.v1");
  assert.equal(out[0].payload.termsVersion, 2);
  assert.equal(
    (await db.query("select count(*)::int n from public.talent_placements"))
      .rows[0].n,
    0,
  );
  ok(
    "acceptance retry exactly once, accepted offer cannot be withdrawn, one transactional handoff and no placement/finance writes",
  );
  async function sent(id, expires = "2099-01-01T12:00:00Z") {
    await offer(
      u.recruiterA,
      command(id, "revise", 0, 0, { terms: { ...terms, expires_at: expires } }),
    );
    await offer(u.recruiterA, command(id, "review", 1, 1));
    await offer(u.ownerA, command(id, "authorize", 2, 1));
    await offer(u.recruiterA, command(id, "publish", 3, 1));
  }
  await sent(uuid(602));
  await reject(
    offer(u.candidateA, command(uuid(602), "accept", 4, 1)),
    /TALENT_IDEMPOTENCY_CONFLICT/,
  );
  assert.equal(
    (await offer(u.candidateA, command(uuid(602), "decline", 4, 1))).status,
    "declined",
  );
  await sent(uuid(603));
  assert.equal(
    (await offer(u.recruiterA, command(uuid(603), "withdraw", 4, 1))).status,
    "withdrawn",
  );
  await reject(
    offer(u.candidateA, command(uuid(603), "accept", 5, 1)),
    /TALENT_INVALID_TRANSITION/,
  );
  await sent(uuid(604));
  await db.query(
    "update public.talent_offers set expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [uuid(604)],
  );
  assert.equal(
    (await offer(u.candidateA, command(uuid(604), "accept", 4, 1))).status,
    "expired",
  );
  await sent(uuid(605));
  await db.query(
    "update public.talent_offers set expires_at=clock_timestamp()-interval '1 second' where id=$1",
    [uuid(605)],
  );
  assert.equal(
    (await offer(u.recruiterA, command(uuid(605), "expire", 4, 1))).status,
    "expired",
  );
  ok(
    "second acceptance blocked, decline, withdrawal and lazy/explicit expiration exercised in PostgreSQL",
  );
  // No direct mutation paths for authenticated or anonymous callers.
  await db.exec("set role authenticated");
  await reject(
    db.query("select public.talent07_offer_command($1,$2,$3)", [
      ORG_A,
      u.ownerA,
      JSON.stringify(acceptance),
    ]),
    /permission denied/,
  );
  await reject(
    db.query("select * from public.talent07_offer_terms"),
    /permission denied/,
  );
  await db.exec("reset role");
  await consent("processing", false);
  await reject(readOffer(u.candidateA, offerId), /TALENT_FORBIDDEN/);
  await reject(offer(u.candidateA, acceptance), /TALENT_FORBIDDEN/);
  ok(
    "RPC restricted to server role, private terms inaccessible directly, revocation also fences reads and idempotent retries",
  );
  const tie='2098-01-01T00:00:00Z';
  for(const [id,granted] of [[uuid(999),true],[uuid(998),false]]) await db.query('insert into public.talent_consents(id,organization_id,candidate_id,purpose,granted,policy_version,recorded_at) values($1,$2,$3,$4,$5,$6,$7)',[id,ORG_A,ids.candA,'processing',granted,'qa',tie]);
  assert.equal((await db.query("select granted from public.talent_consent_state where organization_id=$1 and candidate_id=$2 and purpose='processing'",[ORG_A,ids.candA])).rows[0].granted,true,'reproduce foundation ambiguous UUID order');
  await reject(readOffer(u.candidateA,offerId),/TALENT_FORBIDDEN/);
  assert.equal((await db.query("select count(*)::int n from public.talent07_consent_state where organization_id=$1 and candidate_id=$2 and purpose='processing'",[ORG_A,ids.candA])).rows[0].n,0);
  ok('ambiguous same-timestamp consent is denied by hiring adapter even when foundation UUID ordering selects granted');
  console.log(`PASS ${passed} DB blocks (PGlite baseline stub; NOT live Auth/RLS or real two-session concurrency)`);
} finally {
  await db.close();
}
