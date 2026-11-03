import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import {
  BASELINE_STUB,
  seedSql,
  ORG_A,
  ORG_B,
  users as u,
  ids,
  uuid,
} from './fixtures/talent-foundation.mjs';
import { parseCommand } from '../lib/talent/hiring/input.ts';
import {
  COMMERCIAL_PROPOSALS,
  placementFee,
} from '../lib/talent/hiring/commercial.ts';

test('commercial proposals stay configurable and calculate the signed fee', () => {
  assert.equal(placementFee(2000000, COMMERCIAL_PROPOSALS.Essential), 2880000);
  assert.equal(
    placementFee(3500000, COMMERCIAL_PROPOSALS.Professional),
    7560000,
  );
  assert.equal(
    placementFee(10000000, COMMERCIAL_PROPOSALS.Executive),
    30000000,
  );
  assert.equal(placementFee(10000, COMMERCIAL_PROPOSALS.Essential), 1800000);
});

test('HTTP input rejects forged shape, unsafe money and unauthorized profile fields', () => {
  assert.throws(() =>
    parseCommand({
      action: 'placement',
      requestId: uuid(500),
      expectedVersion: 0,
      applicationId: ids.appA,
      offerId: uuid(600),
      startDate: '2026-11-03',
      feeCents: -1,
    }),
  );
  const c = parseCommand({
    action: 'publish',
    requestId: uuid(500),
    expectedVersion: 0,
    applicationId: ids.appA,
    actorId: u.ownerB,
    profile: {
      name: 'Ana',
      summary: 'Approved',
      email: 'secret',
      competencies: [],
      evidence: [],
    },
  });
  assert.equal(c.input.actorId, undefined);
  assert.equal(c.input.profile.email, undefined);
  assert.throws(() =>
    parseCommand({
      action: 'comment',
      requestId: uuid(500),
      expectedVersion: 0,
      applicationId: ids.appA,
      text: '',
    }),
  );
});
test('transactional hiring room flow and isolation', async () => {
  const db = new PGlite();
  let version = 0,
    n = 700;
  const call = async (
    action,
    input = {},
    actor = u.hmA,
    org = ORG_A,
    client = ids.clientA,
    vacancy = ids.vacancyA,
  ) => {
    const x = {
      ...(action === 'cancel_room' ? {} : { applicationId: ids.appA }),
      requestId: uuid(n++),
      expectedVersion: version,
      ...input,
    };
    await db.exec('set role service_role');
    let result;
    try {
      result = (
        await db.query(
          'select public.talent_hiring_v1($1,$2,$3,$4,$5,$6) as data',
          [org, client, vacancy, actor, action, x],
        )
      ).rows[0].data;
    } finally {
      await db.exec('reset role');
    }
    if (action !== 'read' && action !== 'export') version = result.version;
    return result;
  };
  const deny = async (fn, code) =>
    assert.rejects(fn, (e) => e.message.includes(code));
  try {
    await db.exec(BASELINE_STUB);
    await db.exec(
      readFileSync(
        'supabase/migrations/20261105090000_talent_foundation.sql',
        'utf8',
      ),
    );
    await db.exec(seedSql());
    await db.exec(
      readFileSync('docs/talent/schema-proposals/hiring-room.sql', 'utf8'),
    );
    await db.query(
      `insert into talent_private.hiring_members values($1,$2,$3,'approver',true)`,
      [ORG_A, ids.clientA, u.hmA],
    );
    await db.query(
      `insert into talent_private.hiring_rooms(organization_id,client_id,vacancy_id,primary_approvers,export_allowed) values($1,$2,$3,array[$4::uuid],true)`,
      [ORG_A, ids.clientA, ids.vacancyA, u.hmA],
    );
    await deny(() => call('read'), 'TALENT_DISABLED');
    await db.query(
      `insert into public.talent_feature_flags values($1,'talent.core',true),($1,'talent.hiring_room',true)`,
      [ORG_A],
    );
    const clientC = uuid(301),
      vacancyC = uuid(311);
    await db.query(
      `insert into public.talent_clients(id,organization_id,name) values($1,$2,'Same tenant, different client')`,
      [clientC, ORG_A],
    );
    await db.query(
      `insert into public.talent_vacancies(id,organization_id,client_id,title,status) values($1,$2,$3,'Private vacancy','open')`,
      [vacancyC, ORG_A, clientC],
    );
    await db.query(
      `insert into talent_private.hiring_rooms(organization_id,client_id,vacancy_id) values($1,$2,$3)`,
      [ORG_A, clientC, vacancyC],
    );
    await db.query(
      `insert into talent_private.hiring_members values($1,$2,$3,'viewer',true)`,
      [ORG_A, clientC, u.outsider],
    );
    await deny(
      () => call('read', {}, u.hmA, ORG_A, clientC, vacancyC),
      'TALENT_FORBIDDEN',
    );
    await deny(() => call('read', {}, u.outsider), 'TALENT_FORBIDDEN');
    await deny(
      () => call('export', {}, u.outsider, ORG_A, clientC, vacancyC),
      'TALENT_FORBIDDEN',
    );
    await deny(
      () =>
        call(
          'comment',
          { text: 'viewer' },
          u.outsider,
          ORG_A,
          clientC,
          vacancyC,
        ),
      'TALENT_FORBIDDEN',
    );
    await db.query(
      `update public.profiles set status='suspended' where id=$1`,
      [u.hmA],
    );
    await deny(() => call('read'), 'TALENT_FORBIDDEN');
    await db.query(`update public.profiles set status='active' where id=$1`, [
      u.hmA,
    ]);
    await deny(() => call('read', {}, u.ownerB), 'TALENT_FORBIDDEN');
    await deny(
      () => call('read', {}, u.hmA, ORG_A, ids.clientB),
      'TALENT_FORBIDDEN',
    );
    await deny(
      () => call('comment', { text: 'leak', applicationId: ids.appB }),
      'TALENT_NOT_FOUND',
    );
    assert.equal((await call('read')).candidates.length, 0);
    await deny(
      () => call('publish', { profile: { name: 'Ana' } }, u.ownerA),
      'TALENT_FORBIDDEN',
    );
    await db.query(
      `insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version) values($1,$2,'sharing_with_client',true,'1')`,
      [ORG_A, ids.candA],
    );
    await call(
      'publish',
      {
        profile: {
          name: 'Ana',
          summary: 'Authorized',
          competencies: [{ name: 'SQL', score: 80 }],
          evidence: [],
        },
      },
      u.ownerA,
    );
    const room = await call('read');
    assert.equal(room.candidates.length, 1);
    assert.equal(JSON.stringify(room).includes('ana@example'), false);
    assert.equal(JSON.stringify(room).includes('internal note'), false);
    await call('shortlist', { text: 'Finalista', list: 'terna' });
    await call('comment', { text: 'Entrevistar' });
    assert.equal(
      (
        await db.query(
          'select count(*)::int n from public.talent_shortlist_items where application_id=$1',
          [ids.appA],
        )
      ).rows[0].n,
      1,
    );
    await call('evaluation', {
      text: 'Buen dominio',
      competency: 'SQL',
      score: 85,
    });
    await call('interview', {
      scheduledAt: '2099-01-01T15:00:00Z',
      duration: 60,
    });
    const interview = (
      await db.query(
        'select id from public.talent_interviews where application_id=$1',
        [ids.appA],
      )
    ).rows[0].id;
    await call('cancel_interview', { interviewId: interview });
    await deny(
      () => call('cancel_interview', { interviewId: interview }),
      'TALENT_INVALID_TRANSITION',
    );
    await db.query(
      `update public.talent_applications set stage='screening' where id=$1`,
      [ids.appA],
    );
    for (const stage of ['interview', 'shortlisted', 'offer'])
      await db.query(
        `update public.talent_applications set stage=$1 where id=$2`,
        [stage, ids.appA],
      );
    await call(
      'offer',
      {
        salaryCents: 5000000,
        currency: 'MXN',
        startDate: '2026-01-01',
        expiresAt: '2099-01-01T00:00:00Z',
      },
      u.ownerA,
    );
    const offer = (
      await db.query(
        `select id from public.talent_offers where application_id=$1 and salary_cents=5000000`,
        [ids.appA],
      )
    ).rows[0].id;
    await call('offer', {salaryCents:4000000,currency:'MXN',startDate:'2026-01-01',expiresAt:'2099-01-01T00:00:00Z'},u.ownerA);
    const declined=(await db.query('select id from public.talent_offers where application_id=$1 and salary_cents=4000000',[ids.appA])).rows[0].id;
    await call('approval',{text:'Revisada',decision:'approve',offerId:declined});
    await call('send_offer',{offerId:declined},u.ownerA);
    await call('decline_offer',{offerId:declined,responseReference:'candidate/declined/1'},u.ownerA);
    await deny(()=>call('accept_offer',{offerId:declined,responseReference:'retry'},u.ownerA),'TALENT_INVALID_TRANSITION');
    await deny(
      () => call('send_offer', { offerId: offer }, u.ownerA),
      'TALENT_FORBIDDEN',
    );
    await call('approval', {text:'No aprobada todavía',decision:'reject',offerId:offer});
    await deny(()=>call('send_offer',{offerId:offer},u.ownerA),'TALENT_FORBIDDEN');
    await call('approval', {
      text: 'Adelante',
      decision: 'approve',
      offerId: offer,
    });
    await call('send_offer', { offerId: offer }, u.ownerA);
    await call('negotiation', { text: 'Términos confirmados' });
    await deny(
      () =>
        call(
          'accept_offer',
          { offerId: offer, responseReference: 'signed' },
          u.hmA,
        ),
      'TALENT_FORBIDDEN',
    );
    await call(
      'accept_offer',
      { offerId: offer, responseReference: 'signed/123' },
      u.ownerA,
    );
    await deny(
      () => call('withdraw_offer', { offerId: offer }, u.ownerA),
      'TALENT_INVALID_TRANSITION',
    );
    const contract = {
      plan: 'Professional',
      signedReference: 'contract/1',
      verifiedBy: u.ownerA,
      days: 730,
      paidOnTime: false,
      maxReplacements: 1,
      eligibleReasons: ['performance'],
      exclusions: ['restructure'],
      feeBps: 1800,
      minimumFeeCents: 3000000,
    };
    await db.query(
      `update talent_private.hiring_rooms set contract=$1 where vacancy_id=$2`,
      [contract, ids.vacancyA],
    );
    await call(
      'placement',
      { offerId: offer, startDate: '2026-01-01', feeCents: 10800000 },
      u.ownerA,
    );
    const placement = (
      await db.query(
        `select id from public.talent_placements where application_id=$1`,
        [ids.appA],
      )
    ).rows[0].id;
    await deny(
      () => call('activate_warranty', { placementId: placement }, u.ownerA),
      'TALENT_FORBIDDEN',
    );
    await db.query(`update talent_private.hiring_rooms set contract=$1 where vacancy_id=$2`,[{...contract,plan:null,paidOnTime:true},ids.vacancyA]);
    await deny(()=>call('activate_warranty',{placementId:placement},u.ownerA),'TALENT_FORBIDDEN');
    await db.query(`update talent_private.hiring_rooms set contract=$1 where vacancy_id=$2`,[{...contract,paidOnTime:true},ids.vacancyA]);
    await call('activate_warranty', { placementId: placement }, u.ownerA);
    await call('incident', { text: 'Solicita revisión' });
    await deny(
      () =>
        call(
          'claim_warranty',
          { placementId: placement, text: 'Revisar', reason: 'restructure' },
          u.ownerA,
        ),
      'TALENT_FORBIDDEN',
    );
    await call(
      'claim_warranty',
      {
        placementId: placement,
        text: 'Revisar condiciones',
        reason: 'performance',
      },
      u.ownerA,
    );
    assert.equal(
      (
        await db.query(
          'select status from public.talent_warranties where placement_id=$1',
          [placement],
        )
      ).rows[0].status,
      'claimed',
    );
    await deny(
      () => call('cancel_room', {}, u.ownerA),
      'TALENT_INVALID_TRANSITION',
    );
    await call('cancel_placement', { placementId: placement }, u.ownerA);
    assert.equal(
      (
        await db.query(
          'select status from public.talent_warranties where placement_id=$1',
          [placement],
        )
      ).rows[0].status,
      'void',
    );
    const req = uuid(n++);
    const expected = version;
    await call('message', {
      requestId: req,
      expectedVersion: expected,
      text: 'Seguimiento',
    });
    assert.equal(
      (
        await call('message', {
          requestId: req,
          expectedVersion: expected,
          text: 'Seguimiento',
        })
      ).replay,
      true,
    );
    await deny(
      () =>
        call('message', {
          requestId: req,
          expectedVersion: expected,
          text: 'Diferente',
        }),
      'TALENT_IDEMPOTENCY_CONFLICT',
    );
    await deny(
      () => call('comment', { expectedVersion: 0, text: 'stale' }),
      'TALENT_VERSION_CONFLICT',
    );
    await db.query(
      `insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_at) values($1,$2,'sharing_with_client',false,'1',now()+interval '1 second')`,
      [ORG_A, ids.candA],
    );
    assert.equal((await call('read')).candidates.length, 0);
    assert.equal((await call('read')).events.length, 0);
    await deny(
      () => call('comment', { text: 'revoked consent' }),
      'TALENT_FORBIDDEN',
    );
    await db.query(
      `insert into public.talent_consents(organization_id,candidate_id,purpose,granted,policy_version,recorded_at) values($1,$2,'sharing_with_client',true,'1',now()+interval '2 seconds')`,
      [ORG_A, ids.candA],
    );
    await call('revoke', {}, u.ownerA);
    assert.equal((await call('read')).candidates.length, 0);
    assert.equal((await call('read')).events.length, 0);
    await call('cancel_room', {}, u.ownerA);
    await deny(
      () => call('comment', { text: 'after cancellation' }),
      'TALENT_INVALID_TRANSITION',
    );
    await db.exec(`set role authenticated`);
    await deny(
      () =>
        db.query(`select public.talent_hiring_v1($1,$2,$3,$4)`, [
          ORG_A,
          ids.clientA,
          ids.vacancyA,
          u.ownerA,
        ]),
      'permission denied',
    );
    await deny(
      () => db.query('select * from talent_private.hiring_events'),
      'permission denied',
    );
    await db.exec('reset role');
    assert.ok(
      (
        await db.query(
          'select count(*)::int n from talent_private.hiring_outbox',
        )
      ).rows[0].n > 10,
    );
    await deny(() => call('integration_events', {}, u.hmA), 'TALENT_FORBIDDEN');
    const pending = await call('integration_events', {}, u.ownerA);
    assert.ok(pending.length > 0);
    assert.ok(pending.every((e) => e.client_id === ids.clientA));
    const ack = await call(
      'integration_ack',
      { eventId: pending[0].id, deliveryReference: 'crm/receipt/1' },
      u.ownerA,
    );
    assert.equal(ack.acknowledged, true);
    await db.exec(
      readFileSync('docs/talent/schema-proposals/hiring-room.down.sql', 'utf8'),
    );
    assert.equal(
      (await db.query('select count(*)::int n from public.talent_candidates'))
        .rows[0].n,
      3,
    );
    await db.exec(
      readFileSync('docs/talent/schema-proposals/hiring-room.sql', 'utf8'),
    );
  } finally {
    await db.close();
  }
});
