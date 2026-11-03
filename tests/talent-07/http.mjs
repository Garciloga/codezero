import assert from "node:assert/strict";
import { fixture } from "./fixture.mjs";
process.env.TALENT_ENABLED = "1";
process.env.TALENT_HIRING_ENABLED = "1";
const f = await fixture();
try {
  assert.equal(
    (
      await f.post(
        { kind: "room-read", roomId: f.roomId },
        "https://untrusted.example",
      )
    ).status,
    403,
  );
  process.env.TALENT_HIRING_ENABLED = "0";
  assert.equal(
    (await f.post({ kind: "room-read", roomId: f.roomId })).status,
    404,
  );
  process.env.TALENT_HIRING_ENABLED = "1";
  f.actor.id = f.users.hmA;
  let r = await f.post({ kind: "room-read", roomId: f.roomId });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(
    r.data.data.finalists[0].evidence.find((e) => e.source === "05").score,
    3,
  );
  assert.equal(
    r.data.data.finalists[0].evidence.find((e) => e.source === "06").synthetic,
    true,
  );
  assert.ok(!JSON.stringify(r.data).includes("PRIVATE"));
  assert.ok(!JSON.stringify(r.data).includes("transcript"));
  assert.match(r.headers.get("cache-control"), /no-store/);
  const opinion=await f.post({kind:'committee',roomId:f.roomId,revisionId:'00000000-0000-4000-8000-000000000703',recommendation:'hold',reason:'INTERNAL DELIBERATION: request a human follow-up'});
  assert.equal(opinion.status,200,JSON.stringify(opinion.data));assert.ok(opinion.data.data.committeeId);
  const decision=await f.post({kind:'room',command:{action:'decision',roomId:f.roomId,applicationId:f.ids.appA,committeeId:opinion.data.data.committeeId,decision:'hold',reason:'Human decision pending evidence'}});
  assert.equal(decision.status,200,JSON.stringify(decision.data));
  assert.equal((await f.db.query('select actor_id from public.talent07_decisions')).rows[0].actor_id,f.users.hmA);
  assert.ok(!JSON.stringify((await f.post({kind:'room-read',roomId:f.roomId})).data).includes('INTERNAL DELIBERATION'));
  f.actor.id = f.users.hmA2;
  assert.equal(
    (await f.post({ kind: "room-read", roomId: f.roomId })).status,
    403,
  );
  f.actor.id = f.users.ownerB;
  assert.equal(
    (await f.post({ kind: "room-read", roomId: f.roomId })).status,
    403,
  );
  f.actor.id = f.users.candidateB;
  assert.equal(
    (await f.post({ kind: "offer-read", offerId: f.offerId })).status,
    404,
  );
  f.actor.id = f.users.candidateA;
  r = await f.post({ kind: "offer-read", offerId: f.offerId });
  assert.equal(r.status, 200);
  const command = {
    offerId: f.offerId,
    applicationId: f.ids.appA,
    requestId: crypto.randomUUID(),
    expectedVersion: r.data.data.version,
    termsVersion: r.data.data.termsVersion,
    action: "accept",
    reason: "Candidate accepts the presented conditions",
  };
  const accepted = await f.post({ kind: "offer", command });
  assert.equal(accepted.status, 200);
  assert.equal(accepted.data.data.status, "accepted");
  assert.deepEqual(
    (await f.post({ kind: "offer", command })).data,
    accepted.data,
  );
  assert.equal(
    (
      await f.post({
        kind: "offer",
        command: { ...command, reason: "Different retry" },
      })
    ).status,
    409,
  );
  await f.db.query(
    "insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_by) values($1,$2,'sharing_with_client',false,'qa-2',$3)",
    [f.ORG_A, f.ids.candA, f.users.candidateA],
  );
  f.actor.id = f.users.hmA;
  r = await f.post({ kind: "room-read", roomId: f.roomId });
  assert.equal(r.data.data.finalists.length, 0);
  f.actor.id = null;
  assert.equal(
    (await f.post({ kind: "offer-read", offerId: f.offerId })).status,
    403,
  );
  console.log(
    "PASS actual HTTP handler -> service -> PostgreSQL: CSRF, flags, consented projection, private exclusion, assigned HM, tenants, own offers, versioned acceptance/retries and live-session revocation (session/transport doubles).",
  );
} finally {
  await f.close();
}
