// Functional SQL certification for PR #742 migrations, run after the full migration chain
// on a disposable PGlite database. Never touches production.
import assert from 'node:assert/strict';
let pass = 0, fail = 0; const results = [];
const U = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export default async function (db) {
  const T = async (name, fn) => {
    try { await fn(); pass++; results.push(['PASS', name]); }
    catch (e) { fail++; results.push(['FAIL', name + ' :: ' + String(e.message).slice(0, 200)]); }
  };
  const as = async (role, uid, sql, args = []) => {
    await db.exec('begin');
    try {
      await db.query(`select set_config('request.jwt.claim.sub',$1,true)`, [uid ?? '']);
      await db.exec(`set local role ${role}`);
      const r = await db.query(sql, args); await db.exec('commit'); return r.rows;
    } catch (e) { await db.exec('rollback'); throw e; }
  };
  const rejects = async (p, re) => {
    let err; try { await p; } catch (e) { err = e; }
    assert.ok(err, 'expected failure'); if (re) assert.match(String(err.message), re);
  };
  const su = (sql, args = []) => db.query(sql, args).then(r => r.rows);

  const [adminA, empA, subjA, adminB, empB, adminC] = [101, 102, 103, 201, 202, 301].map(U);
  const [orgA, orgB, orgC] = [11, 22, 33].map(U);
  for (const u of [adminA, empA, subjA, adminB, empB, adminC]) {
    await su(`insert into auth.users(id,email) values($1,$2)`, [u, u.slice(-3) + '@test.invalid']);
    await su(`insert into public.profiles(id,email,role,status) values($1,$2,'user','active') on conflict (id) do update set status='active'`, [u, u.slice(-3) + '@test.invalid']);
  }
  for (const [o, n] of [[orgA, 'Org A'], [orgB, 'Org B'], [orgC, 'Org C']])
    await su(`insert into public.organizations(id,name) values($1,$2)`, [o, n]);
  for (const [o, plan, u] of [[orgA, 'enterprise', adminA], [orgB, 'enterprise', adminB], [orgC, 'starter', adminC]])
    await su(`insert into public.organization_contracts(organization_id,reference,seat_limit,plan_name,valid_until,active,recorded_by) values($1::uuid,'TEST-'||$1::text,50,$2,now()+interval '1 year',true,$3) on conflict (organization_id) do update set active=true`, [o, plan, u]);
  const mem = [[orgA, adminA, 'owner'], [orgA, empA, 'learner'], [orgA, subjA, 'learner'], [orgB, adminB, 'owner'], [orgB, empB, 'learner'], [orgC, adminC, 'owner']];
  for (const [o, u, r] of mem)
    await su(`insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values($1,$2,$3,$4,true)`, [o, u, 'Persona ' + u.slice(-3), r]);
  for (const o of [orgA, orgB, orgC]) await su(`select public.rebuild_organization_access($1)`, [o]);
  // Screening operator licence (20261121090000): company-wide manual grant for A and B; C has none.
  for (const o of [orgA, orgB])
    await su(`insert into public.organization_module_entitlements(organization_id,entitlement_key,seat_limit,valid_until,active,sources) values($1,'screening',0,'infinity',true,array['manual_cert']) on conflict (organization_id,entitlement_key) do update set active=true, valid_until='infinity', sources=array['manual_cert']`, [o]);
  // Org C: performance module not contracted (fail-closed check).
  await su(`update public.organization_module_entitlements set active=false where organization_id=$1 and entitlement_key='performance_reviews'`, [orgC]);

  const [{ id: cycleA }] = await su(`insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,created_by,review_mode) values($1,'Ciclo 360 A',current_date-1,current_date+10,'open',$2,'360') returning id`, [orgA, adminA]);
  const [{ id: cycleC }] = await su(`insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,created_by) values($1,'Ciclo C',current_date-1,current_date+10,'open',$2) returning id`, [orgC, adminC]);

  await T('perf access: admin A has performance_reviews; org C fails closed', async () => {
    assert.equal((await as('authenticated', adminA, `select public.has_module_access($1,'performance_reviews') ok`, [orgA]))[0].ok, true);
    assert.equal((await as('authenticated', adminC, `select public.has_module_access($1,'performance_reviews') ok`, [orgC]))[0].ok, false);
  });
  await T('review_mode default custom and rejects unknown mode', async () => {
    assert.equal((await su(`select review_mode from public.perf_review_cycles where id=$1`, [cycleC]))[0].review_mode, 'custom');
    await rejects(su(`update public.perf_review_cycles set review_mode='45' where id=$1`, [cycleC]), /check/i);
  });

  const invite = (uid, cycle, subject, email) => as('authenticated', uid, `select public.perf_external_invite_create($1,$2,$3,'client',7) r`, [cycle, subject, email]).then(r => r[0].r);
  const tokens = [];
  await T('admin A creates guest invitation; DB stores only SHA-256', async () => {
    const r = await invite(adminA, cycleA, subjA, 'Cliente1@Example.com');
    assert.match(r.token, /^[a-f0-9]{64}$/); tokens.push(r.token);
    const [row] = await su(`select token_sha256,guest_email from public.perf_external_invitations where id=$1`, [r.invitationId]);
    assert.notEqual(row.token_sha256, r.token); assert.equal(row.guest_email, 'cliente1@example.com');
  });
  await T('employee cannot create invitation (FEEDBACK_FORBIDDEN)', () => rejects(invite(empA, cycleA, subjA, 'x@example.com'), /FEEDBACK_FORBIDDEN/));
  await T('org B admin cannot invite on org A cycle (cross-tenant)', () => rejects(invite(adminB, cycleA, subjA, 'y@example.com'), /FEEDBACK_FORBIDDEN/));
  await T('org C without contract cannot invite (fail-closed)', () => rejects(invite(adminC, cycleC, adminC, 'z@example.com'), /FEEDBACK_FORBIDDEN/));
  await T('cannot invite about a subject from another org', () => rejects(invite(adminA, cycleA, empB, 'w@example.com'), /FEEDBACK_FORBIDDEN/));
  await T('duplicate guest for same subject rejected', () => rejects(invite(adminA, cycleA, subjA, 'cliente1@example.com'), /unique|duplicate/i));
  await T('anon preview with valid token returns minimal data; bad token returns null', async () => {
    const p = (await as('anon', null, `select public.perf_external_invitation_preview($1) p`, [tokens[0]]))[0].p;
    assert.equal(p.subject, 'Persona 103'); assert.equal(p.guest_email, undefined);
    assert.equal((await as('anon', null, `select public.perf_external_invitation_preview($1) p`, ['0'.repeat(64)]))[0].p, null);
  });
  const submit = (tok, scores) => as('anon', null, `select public.perf_external_submit($1,$2::jsonb,null) ok`, [tok, JSON.stringify(scores)]);
  const good = { communication: 4, collaboration: 5, delivery: 3, professionalism: 4 };
  await T('malformed scores rejected (6, missing key, extra key)', async () => {
    await rejects(submit(tokens[0], { ...good, delivery: 6 }), /FEEDBACK_BAD_RESPONSE/);
    await rejects(submit(tokens[0], { communication: 4, collaboration: 5, delivery: 3 }), /FEEDBACK_BAD_RESPONSE/);
    await rejects(submit(tokens[0], { ...good, extra: 1 }), /FEEDBACK_BAD_RESPONSE/);
  });
  await T('anon submits once; reuse of token rejected', async () => {
    assert.equal((await submit(tokens[0], good))[0].ok, true);
    await rejects(submit(tokens[0], good), /FEEDBACK_INVITE_INVALID/);
  });
  await T('anon has no direct table access to invitations/submissions', async () => {
    await rejects(as('anon', null, `select * from public.perf_external_invitations`), /permission denied/);
    await rejects(as('anon', null, `select * from public.perf_external_submissions`), /permission denied/);
  });
  await T('no authenticated user can read individual submissions (incl. admin)', () =>
    rejects(as('authenticated', adminA, `select * from public.perf_external_submissions`), /permission denied/));
  await T('RLS: admin A sees own invitations; admin B and employee A see none', async () => {
    assert.ok((await as('authenticated', adminA, `select id from public.perf_external_invitations`)).length >= 1);
    assert.equal((await as('authenticated', adminB, `select id from public.perf_external_invitations`)).length, 0);
    assert.equal((await as('authenticated', empA, `select id from public.perf_external_invitations`)).length, 0);
  });
  const summary = uid => as('authenticated', uid, `select public.perf_external_summary($1,$2) s`, [cycleA, subjA]).then(r => r[0].s);
  await T('summary hidden below 3 responses', async () => {
    for (const e of ['c2@example.com']) { const r = await invite(adminA, cycleA, subjA, e); tokens.push(r.token); await submit(r.token, good); }
    const s = await summary(adminA); assert.equal(s.visible, false); assert.equal(s.minimum, 3);
  });
  const setCycle = st => su(`update public.perf_review_cycles set state=$2 where id=$1`, [cycleA, st]);
  await T('summary withheld while cycle open even with 3 responses (D7 fix)', async () => {
    const r = await invite(adminA, cycleA, subjA, 'c3@example.com'); tokens.push(r.token);
    await submit(r.token, { communication: 1, collaboration: 1, delivery: 1, professionalism: 1 });
    const s = await summary(adminA); assert.equal(s.visible, false); assert.equal(s.reason, 'cycle_open');
  });
  await T('summary visible after cycle closes with 3 responses, aggregates only', async () => {
    await setCycle('closed');
    try { const s = await summary(adminA); assert.equal(s.visible, true); assert.equal(s.responseCount, 3); assert.equal(Number(s.averages.communication), 3); }
    finally { await setCycle('open'); }
  });
  await T('summary forbidden for employee and for org B admin', async () => {
    await rejects(summary(empA), /FEEDBACK_FORBIDDEN/); await rejects(summary(adminB), /FEEDBACK_FORBIDDEN/);
  });
  await T('revocation: org B cannot revoke; admin A revokes; revoked token unusable', async () => {
    const r = await invite(adminA, cycleA, subjA, 'c4@example.com');
    await rejects(as('authenticated', adminB, `select public.perf_external_invite_revoke($1)`, [r.invitationId]), /FEEDBACK_FORBIDDEN/);
    assert.equal((await as('authenticated', adminA, `select public.perf_external_invite_revoke($1) ok`, [r.invitationId]))[0].ok, true);
    assert.equal((await as('anon', null, `select public.perf_external_invitation_preview($1) p`, [r.token]))[0].p, null);
    await rejects(submit(r.token, good), /FEEDBACK_INVITE_INVALID/);
  });
  await T('expired token: preview null, submit rejected', async () => {
    const r = await invite(adminA, cycleA, subjA, 'c5@example.com');
    await su(`update public.perf_external_invitations set expires_at=now()-interval '1 minute' where id=$1`, [r.invitationId]);
    assert.equal((await as('anon', null, `select public.perf_external_invitation_preview($1) p`, [r.token]))[0].p, null);
    await rejects(submit(r.token, good), /FEEDBACK_INVITE_INVALID/);
  });
  await T('closed cycle blocks new submissions', async () => {
    const r = await invite(adminA, cycleA, subjA, 'c6@example.com');
    await su(`update public.perf_review_cycles set state='closed' where id=$1`, [cycleA]);
    try { await rejects(submit(r.token, good), /FEEDBACK_CYCLE_CLOSED/); }
    finally { await su(`update public.perf_review_cycles set state='open' where id=$1`, [cycleA]); }
  });
  await T('no incremental aggregates: open-cycle summary never exposes averages (D7 fix)', async () => {
    const r = await invite(adminA, cycleA, subjA, 'c7@example.com');
    await submit(r.token, { communication: 5, collaboration: 5, delivery: 5, professionalism: 5 });
    const s = await summary(adminA); assert.equal(s.visible, false); assert.equal(s.averages, undefined);
  });

  // ---------------- Screening ----------------
  const createCase = uid => as('authenticated', uid, `select public.screening_case_create($1,'Ana Candidata','ana@example.com','Analista') r`, [orgA]).then(r => r[0].r);
  let c1;
  await T('admin A creates screening case with 12 checks and audit event', async () => {
    c1 = await createCase(adminA);
    assert.equal((await su(`select count(*)::int n from public.screening_checks where case_id=$1`, [c1.caseId]))[0].n, 12);
    assert.equal((await su(`select count(*)::int n from public.screening_audit_events where case_id=$1 and event_kind='case_created'`, [c1.caseId]))[0].n, 1);
  });
  await T('employee A and admin B cannot create case in org A', async () => {
    await rejects(createCase(empA), /SCREENING_FORBIDDEN/); await rejects(createCase(adminB), /SCREENING_FORBIDDEN/);
  });
  await T('RLS screening: admin A sees case; admin B / employee A see none; anon denied', async () => {
    assert.equal((await as('authenticated', adminA, `select id from public.screening_cases`)).length, 1);
    assert.equal((await as('authenticated', adminB, `select id from public.screening_cases`)).length, 0);
    assert.equal((await as('authenticated', empA, `select id from public.screening_checks`)).length, 0);
    await rejects(as('anon', null, `select * from public.screening_cases`), /permission denied/);
  });
  const upd = (uid, c, t, s, src = null, sum = null) => as('authenticated', uid, `select public.screening_check_update($1,$2,$3,$4,$5) ok`, [c, t, s, src, sum]);
  await T('no verification before consent (SCREENING_CONSENT_REQUIRED)', () => rejects(upd(adminA, c1.caseId, 'identity', 'in_review'), /SCREENING_CONSENT_REQUIRED/));
  const consent = (tok, a) => as('anon', null, `select public.screening_candidate_consent($1,$2) ok`, [tok, a]);
  await T('candidate grants consent once; second grant denied', async () => {
    assert.equal((await consent(c1.consentToken, 'grant'))[0].ok, true);
    await rejects(consent(c1.consentToken, 'grant'), /TRANSITION_DENIED/);
  });
  await T('verified requires source + summary >= 10 chars', () => rejects(upd(adminA, c1.caseId, 'identity', 'verified', 'candidate_document', 'ok'), /SCREENING_INVALID_CHECK/));
  await T('org B admin cannot update org A checks', () => rejects(upd(adminB, c1.caseId, 'identity', 'in_review'), /SCREENING_FORBIDDEN/));
  await T('finalize blocked while checks unresolved; succeeds once resolved', async () => {
    await rejects(as('authenticated', adminA, `select public.screening_case_finalize($1)`, [c1.caseId]), /SCREENING_CHECKS_UNRESOLVED/);
    await upd(adminA, c1.caseId, 'identity', 'verified', 'candidate_document', 'INE revisada en entrevista');
    for (const t of ['curp', 'nss', 'imss_weeks', 'employment', 'references', 'education', 'professional_license', 'certifications', 'work_authorization', 'declared_address', 'clarifications'])
      await upd(adminA, c1.caseId, t, 'not_applicable');
    assert.equal((await as('authenticated', adminA, `select public.screening_case_finalize($1) ok`, [c1.caseId]))[0].ok, true);
  });
  await T('audit table is read-only for admins (no update/delete)', async () => {
    await rejects(as('authenticated', adminA, `update public.screening_audit_events set summary='x'`), /permission denied/);
    await rejects(as('authenticated', adminA, `delete from public.screening_audit_events`), /permission denied/);
  });
  await T('consent withdrawal cancels case and blocks further checks', async () => {
    const c2 = await createCase(adminA); await consent(c2.consentToken, 'grant');
    assert.equal((await consent(c2.consentToken, 'withdraw'))[0].ok, true);
    const [row] = await su(`select status,consent_state from public.screening_cases where id=$1`, [c2.caseId]);
    assert.deepEqual([row.status, row.consent_state], ['cancelled', 'withdrawn']);
    await rejects(upd(adminA, c2.caseId, 'identity', 'in_review'), /SCREENING_CONSENT_REQUIRED/);
  });
  await T('RISK probe: withdrawal after reviewed is accepted but reviewed data is not purged', async () => {
    assert.equal((await consent(c1.consentToken, 'withdraw'))[0].ok, true);
    const n = (await su(`select count(*)::int n from public.screening_checks where case_id=$1 and evidence_summary is not null`, [c1.caseId]))[0].n;
    assert.ok(n >= 1);
  });
  await T('withdrawal still possible after link expiry; grant/decline are not (D9 fix)', async () => {
    const c3 = await createCase(adminA); await consent(c3.consentToken, 'grant');
    await su(`update public.screening_cases set consent_link_expires_at=now()-interval '1 minute' where id=$1`, [c3.caseId]);
    assert.equal((await consent(c3.consentToken, 'withdraw'))[0].ok, true);
    const c5 = await createCase(adminA);
    await su(`update public.screening_cases set consent_link_expires_at=now()-interval '1 minute' where id=$1`, [c5.caseId]);
    await rejects(consent(c5.consentToken, 'grant'), /SCREENING_LINK_EXPIRED/);
  });
  await T('declined consent cancels case', async () => {
    const c4 = await createCase(adminA); assert.equal((await consent(c4.consentToken, 'decline'))[0].ok, true);
    assert.equal((await su(`select status from public.screening_cases where id=$1`, [c4.caseId]))[0].status, 'cancelled');
  });

  // ---------------- Screening evidence + redaction (20261120090000) ----------------
  const reg = (uid, c, type = 'identity', mime = 'application/pdf', size = 2048) => as('authenticated', uid,
    `select public.screening_evidence_register($1,$2,'ine.pdf',$3,$4) r`, [c, type, mime, size]).then(r => r[0].r);
  const ev = await createCase(adminA);
  await T('evidence: cannot attach files before consent', () => rejects(reg(adminA, ev.caseId), /SCREENING_CONSENT_REQUIRED/));
  await consent(ev.consentToken, 'grant');
  let f1;
  await T('evidence: admin reserves path org/case/file; employee and org B are rejected', async () => {
    f1 = await reg(adminA, ev.caseId);
    assert.equal(f1.objectPath, `${orgA}/${ev.caseId}/${f1.fileId}`);
    await rejects(reg(empA, ev.caseId), /SCREENING_FORBIDDEN/);
    await rejects(reg(adminB, ev.caseId), /SCREENING_FORBIDDEN/);
  });
  await T('evidence: invalid type, size or check rejected', async () => {
    await rejects(reg(adminA, ev.caseId, 'identity', 'application/zip'), /SCREENING_INVALID_EVIDENCE/);
    await rejects(reg(adminA, ev.caseId, 'identity', 'application/pdf', 20 * 1024 * 1024), /SCREENING_INVALID_EVIDENCE/);
    await rejects(reg(adminA, ev.caseId, 'not_a_check'), /SCREENING_INVALID_EVIDENCE/);
  });
  await T('evidence: unconfirmed file is invisible and not downloadable', async () => {
    await rejects(as('authenticated', adminA, `select public.screening_evidence_download($1)`, [f1.fileId]), /SCREENING_EVIDENCE_UNAVAILABLE/);
  });
  await T('evidence: only the uploader confirms; failed upload removes the reservation', async () => {
    await rejects(as('authenticated', adminB, `select public.screening_evidence_confirm($1,true)`, [f1.fileId]), /SCREENING_FORBIDDEN/);
    assert.equal((await as('authenticated', adminA, `select public.screening_evidence_confirm($1,true) ok`, [f1.fileId]))[0].ok, true);
    const f2 = await reg(adminA, ev.caseId, 'curp');
    assert.equal((await as('authenticated', adminA, `select public.screening_evidence_confirm($1,false) ok`, [f2.fileId]))[0].ok, false);
    assert.equal((await su(`select count(*)::int n from public.screening_evidence_files where id=$1`, [f2.fileId]))[0].n, 0);
  });
  await T('evidence: download is authorized per org and audited', async () => {
    const d = (await as('authenticated', adminA, `select public.screening_evidence_download($1) d`, [f1.fileId]))[0].d;
    assert.equal(d.objectPath, f1.objectPath);
    await rejects(as('authenticated', adminB, `select public.screening_evidence_download($1)`, [f1.fileId]), /SCREENING_FORBIDDEN/);
    await rejects(as('authenticated', empA, `select public.screening_evidence_download($1)`, [f1.fileId]), /SCREENING_FORBIDDEN/);
    assert.equal((await su(`select count(*)::int n from public.screening_audit_events where case_id=$1 and event_kind='evidence_downloaded'`, [ev.caseId]))[0].n, 1);
  });
  await T('evidence RLS: admin A lists files; admin B and employee see none; no direct writes', async () => {
    assert.equal((await as('authenticated', adminA, `select id from public.screening_evidence_files where case_id=$1`, [ev.caseId])).length, 1);
    assert.equal((await as('authenticated', adminB, `select id from public.screening_evidence_files`)).length, 0);
    assert.equal((await as('authenticated', empA, `select id from public.screening_evidence_files`)).length, 0);
    await rejects(as('authenticated', adminA, `update public.screening_evidence_files set file_name='x'`), /permission denied/);
  });
  await T('redaction refused while consent is granted', () =>
    rejects(as('authenticated', adminA, `select public.screening_case_redact($1)`, [ev.caseId]), /SCREENING_REDACTION_NOT_ALLOWED/));
  await T('redaction after withdrawal: identity and evidence removed, paths returned, audit kept, retry-safe', async () => {
    await upd(adminA, ev.caseId, 'identity', 'verified', 'candidate_document', 'INE revisada en entrevista');
    await consent(ev.consentToken, 'withdraw');
    await rejects(as('authenticated', adminB, `select public.screening_case_redact($1)`, [ev.caseId]), /SCREENING_FORBIDDEN/);
    const r = (await as('authenticated', adminA, `select public.screening_case_redact($1) r`, [ev.caseId]))[0].r;
    assert.equal(r.alreadyRedacted, false); assert.deepEqual(r.objectPaths, [f1.objectPath]);
    const [row] = await su(`select candidate_name,candidate_email,redacted_at from public.screening_cases where id=$1`, [ev.caseId]);
    assert.equal(row.candidate_name, 'Datos retirados'); assert.ok(row.redacted_at);
    assert.equal((await su(`select count(*)::int n from public.screening_checks where case_id=$1 and evidence_summary is not null`, [ev.caseId]))[0].n, 0);
    await rejects(as('authenticated', adminA, `select public.screening_evidence_download($1)`, [f1.fileId]), /SCREENING_EVIDENCE_UNAVAILABLE/);
    assert.ok((await su(`select count(*)::int n from public.screening_audit_events where case_id=$1`, [ev.caseId]))[0].n >= 5);
    assert.equal((await su(`select count(*)::int n from public.screening_audit_events where case_id=$1 and event_kind in ('evidence_added','evidence_downloaded') and summary is not null`, [ev.caseId]))[0].n, 0);
    const again = (await as('authenticated', adminA, `select public.screening_case_redact($1) r`, [ev.caseId]))[0].r;
    assert.equal(again.alreadyRedacted, true); assert.deepEqual(again.objectPaths, [f1.objectPath]);
  });

  // ---------------- Retention sweep (20261120100000) ----------------
  await T('retention: only service_role may run the sweep', () =>
    rejects(as('authenticated', adminA, `select public.screening_retention_sweep(30,50)`), /permission denied/));
  await T('retention: redacts only declined/withdrawn cases older than 30 days, audits as system', async () => {
    const old = await createCase(adminA); await consent(old.consentToken, 'grant'); await consent(old.consentToken, 'withdraw');
    const recent = await createCase(adminA); await consent(recent.consentToken, 'decline');
    const active = await createCase(adminA); await consent(active.consentToken, 'grant');
    await su(`update public.screening_cases set consent_withdrawn_at=now()-interval '31 days', updated_at=now()-interval '31 days' where id=$1`, [old.caseId]);
    await su(`update public.screening_cases set updated_at=now()-interval '31 days' where id=$1`, [active.caseId]);
    const r = (await as('service_role', null, `select public.screening_retention_sweep(30,50) r`))[0].r;
    assert.ok(r.redactedCases >= 1);
    const st = async id => (await su(`select redacted_at is not null red, candidate_name from public.screening_cases where id=$1`, [id]))[0];
    assert.equal((await st(old.caseId)).red, true); assert.equal((await st(old.caseId)).candidate_name, 'Datos retirados');
    assert.equal((await st(recent.caseId)).red, false, 'declined 0 days ago stays');
    assert.equal((await st(active.caseId)).red, false, 'active consent never swept');
    assert.equal((await su(`select count(*)::int n from public.screening_audit_events where case_id=$1 and event_kind='evidence_redacted' and actor_kind='system'`, [old.caseId]))[0].n, 1);
    const again = (await as('service_role', null, `select public.screening_retention_sweep(30,50) r`))[0].r;
    assert.equal(again.redactedCases, 0, 'idempotent');
  });
  await T('retention: admin redaction still works through the shared core', async () => {
    const c = await createCase(adminA); await consent(c.consentToken, 'decline');
    const r = (await as('authenticated', adminA, `select public.screening_case_redact($1) r`, [c.caseId]))[0].r;
    assert.equal(r.alreadyRedacted, false);
    await rejects(as('authenticated', adminB, `select public.screening_case_redact($1)`, [c.caseId]), /SCREENING_FORBIDDEN/);
  });

  // ---------------- Plan catalog + included 360 claims (20261120101000) ----------------
  await T('catalog: contracts accept the new plans; legacy plans still valid; unknown rejected', async () => {
    for (const pl of ['core', 'workforce', 'growth', 'complete', 'empresa_free', 'enterprise'])
      await su(`update public.organization_contracts set plan_name=$2 where organization_id=$1`, [orgB, pl]);
    await rejects(su(`update public.organization_contracts set plan_name='platinum' where organization_id=$1`, [orgB]), /check/i);
    const ents = (await as('authenticated', adminA, `select public.commercial_plan_effective_entitlements('complete') e`))[0].e;
    for (const e of ['time_off', 'time_tracking', 'performance_reviews', 'screening', 'learning', 'academy', 'talent']) assert.ok(ents.includes(e), e);
    assert.deepEqual((await as('authenticated', adminA, `select public.commercial_plan_effective_entitlements('empresa_free') e`))[0].e, []);
  });
  const claim = (uid, cyc, n = null) => as('authenticated', uid, `select public.perf_360_claim_included_cycle($1,$2) r`, [cyc, n]).then(r => r[0].r);
  const newCycle = async (name, mode = '360', org = orgA, by = adminA) => (await su(`insert into public.perf_review_cycles(organization_id,name,starts_on,ends_on,state,created_by,review_mode) values($1,$2,current_date-1,current_date+10,'open',$3,$4) returning id`, [org, name, by, mode]))[0].id;
  // Roster: orgA already has adminA, empA, subjA; add 27 real members -> 30 with performance_reviews.
  const extra = [];
  for (let i = 0; i < 27; i++) {
    const u = U(5000 + i); extra.push(u);
    await su(`insert into auth.users(id,email) values($1,$2)`, [u, `r${i}@test.invalid`]);
    await su(`insert into public.profiles(id,email,role,status) values($1,$2,'user','active') on conflict (id) do update set status='active'`, [u, `r${i}@test.invalid`]);
    await su(`insert into public.organization_memberships(organization_id,user_id,display_name,role,active) values($1,$2,$3,'learner',true)`, [orgA, u, 'Roster ' + i]);
  }
  await su(`select public.rebuild_organization_access($1)`, [orgA]);
  const resetClaims = () => su(`delete from public.perf_360_included_cycle_claims where organization_id=$1`, [orgA]);
  await T('360 roster: evaluated count comes from the real roster, typed numbers are ignored', async () => {
    await su(`update public.organization_contracts set plan_name='growth', seat_limit=50, active=true, valid_until=now()+interval '1 year' where organization_id=$1`, [orgA]);
    await resetClaims();
    const r = await claim(adminA, await newCycle('360 roster'), 99);
    assert.equal(r.included, true); assert.equal(r.evaluated, 30); assert.equal(r.source, 'plan');
    assert.equal((await su(`select evaluated_count from public.perf_360_included_cycle_claims where organization_id=$1`, [orgA]))[0].evaluated_count, 30);
  });
  await T('360 roster: inactive members do not count; fewer than 12 is rejected', async () => {
    await resetClaims();
    await su(`update public.organization_memberships set active=false where organization_id=$1 and user_id=$2`, [orgA, extra[0]]);
    assert.equal((await claim(adminA, await newCycle('360 roster-1'))).evaluated, 29);
    await su(`update public.organization_memberships set active=true where organization_id=$1 and user_id=$2`, [orgA, extra[0]]);
    await rejects(claim(adminB, await newCycle('360 B', '360', orgB, adminB)), /360_GROUP_MIN_12/);
  });
  await T('360 claims: Growth 1/year without charge; no double consumption; beyond allowance not included', async () => {
    await resetClaims();
    const c1 = await newCycle('360 G1'), c2 = await newCycle('360 G2');
    const r1 = await claim(adminA, c1); assert.equal(r1.included, true); assert.equal(r1.charge, false); assert.equal(r1.remaining, 0);
    const again = await claim(adminA, c1); assert.equal(again.reason, 'already_claimed'); assert.equal(again.charge, false);
    assert.equal((await su(`select count(*)::int n from public.perf_360_included_cycle_claims where cycle_id=$1`, [c1]))[0].n, 1);
    const r2 = await claim(adminA, c2); assert.equal(r2.included, false); assert.equal(r2.reason, 'yearly_allowance_used'); assert.equal(r2.evaluated, 30);
  });
  await T('360 credits: only service_role grants; idempotent by reference; reference reuse rejected', async () => {
    await rejects(as('authenticated', adminA, `select public.perf_360_credit_grant($1,'corporate','manual_owner','ref-cert-1')`, [orgA]), /permission denied/);
    const g = (await as('service_role', null, `select public.perf_360_credit_grant($1,'business','manual_owner','ref-cert-biz') r`, [orgA]))[0].r;
    assert.equal(g.duplicate, false);
    assert.equal((await as('service_role', null, `select public.perf_360_credit_grant($1,'business','manual_owner','ref-cert-biz') r`, [orgA]))[0].r.duplicate, true);
    await rejects(as('service_role', null, `select public.perf_360_credit_grant($1,'corporate','manual_owner','ref-cert-biz')`, [orgA]), /CREDIT_REFERENCE_REUSED/);
    await rejects(as('service_role', null, `select public.perf_360_credit_grant($1,'gold','manual_owner','ref-x')`, [orgA]), /CREDIT_BAD_INPUT/);
  });
  await T('360 credits: a too-small package is not used; the smallest covering package is consumed once', async () => {
    const c3 = await newCycle('360 credit');
    assert.equal((await claim(adminA, c3)).included, false, 'business(21) does not cover roster 30');
    await as('service_role', null, `select public.perf_360_credit_grant($1,'enterprise','manual_owner','ref-cert-ent')`, [orgA]);
    await as('service_role', null, `select public.perf_360_credit_grant($1,'corporate','manual_owner','ref-cert-corp')`, [orgA]);
    const r = await claim(adminA, c3);
    assert.equal(r.included, true); assert.equal(r.charge, false); assert.equal(r.source, 'purchased_credit'); assert.equal(r.package, 'corporate');
    assert.equal((await claim(adminA, c3)).reason, 'already_claimed');
    assert.equal((await su(`select count(*)::int n from public.perf_360_purchased_cycle_credits where organization_id=$1 and consumed_cycle_id is not null`, [orgA]))[0].n, 1);
    await rejects(su(`update public.perf_360_purchased_cycle_credits set consumed_cycle_id=$1, consumed_at=now() where external_reference='ref-cert-ent'`, [c3]), /unique|duplicate/i);
  });
  await T('360 credits: expired credits are ignored; admin A reads own credits, admin B none', async () => {
    await su(`update public.perf_360_purchased_cycle_credits set expires_at=now()-interval '1 day' where external_reference='ref-cert-ent'`);
    assert.equal((await claim(adminA, await newCycle('360 expired'))).included, false);
    assert.ok((await as('authenticated', adminA, `select id from public.perf_360_purchased_cycle_credits`)).length >= 3);
    assert.equal((await as('authenticated', adminB, `select id from public.perf_360_purchased_cycle_credits`)).length, 0);
    await su(`delete from public.perf_360_purchased_cycle_credits where organization_id=$1`, [orgA]);
  });
  await T('360 claims: Complete includes 2/year', async () => {
    await resetClaims();
    await su(`update public.organization_contracts set plan_name='complete' where organization_id=$1`, [orgA]);
    const a = await newCycle('360 C1'), b = await newCycle('360 C2'), c = await newCycle('360 C3');
    assert.equal((await claim(adminA, a)).included, true);
    assert.equal((await claim(adminA, b)).included, true);
    assert.equal((await claim(adminA, c)).reason, 'yearly_allowance_used');
  });
  await T('360 claims: seats, plan, contract, role and tenant are enforced (fail-closed)', async () => {
    await resetClaims();
    const cyc = await newCycle('360 T');
    await su(`update public.organization_contracts set seat_limit=20 where organization_id=$1`, [orgA]);
    assert.equal((await claim(adminA, cyc)).reason, 'evaluated_exceed_licensed_seats');
    await su(`update public.organization_contracts set seat_limit=50 where organization_id=$1`, [orgA]);
    assert.equal((await claim(adminA, await newCycle('90 T', '90'))).reason, 'not_360');
    await rejects(claim(empA, cyc), /FEEDBACK_FORBIDDEN/);
    await rejects(claim(adminB, cyc), /FEEDBACK_FORBIDDEN/);
    await su(`update public.organization_contracts set plan_name='core' where organization_id=$1`, [orgA]);
    assert.equal((await claim(adminA, cyc)).reason, 'plan_without_included_cycles');
    await su(`update public.organization_contracts set plan_name='growth', active=false where organization_id=$1`, [orgA]);
    assert.equal((await claim(adminA, cyc)).reason, 'no_active_contract');
    await su(`update public.organization_contracts set plan_name='enterprise', active=true where organization_id=$1`, [orgA]);
    assert.equal((await claim(adminA, cyc)).reason, 'plan_without_included_cycles', 'legacy plan has no included cycles');
  });
  await T('Screening licence: owner/admin without a screening seat cannot read or operate cases', async () => {
    await su(`update public.organization_module_entitlements set active=false where organization_id=$1 and entitlement_key='screening'`, [orgB]);
    await rejects(as('authenticated', adminB, `select public.screening_case_create($1,'Sin Licencia','sl@example.com','Analista')`, [orgB]), /SCREENING_FORBIDDEN/);
    assert.equal((await as('authenticated', adminB, `select id from public.screening_cases`)).length, 0);
    await su(`update public.organization_module_entitlements set active=true where organization_id=$1 and entitlement_key='screening'`, [orgB]);
    const ok = (await as('authenticated', adminB, `select public.screening_case_create($1,'Con Licencia','cl@example.com','Analista') r`, [orgB]))[0].r;
    assert.ok(ok.caseId);
  });
  await T('360 claims: admin A reads own claims; admin B and employees read none; no direct writes', async () => {
    await su(`update public.organization_contracts set plan_name='growth' where organization_id=$1`, [orgA]);
    await claim(adminA, await newCycle('360 R'), 20);
    assert.ok((await as('authenticated', adminA, `select id from public.perf_360_included_cycle_claims`)).length >= 1);
    assert.equal((await as('authenticated', adminB, `select id from public.perf_360_included_cycle_claims`)).length, 0);
    assert.equal((await as('authenticated', empA, `select id from public.perf_360_included_cycle_claims`)).length, 0);
    await rejects(as('authenticated', adminA, `delete from public.perf_360_included_cycle_claims`), /permission denied/);
  });

  // ---------------- Plan rights in recompute (20261120110000) ----------------
  const ent = async (org, k) => (await su(`select active, sources from public.organization_module_entitlements where organization_id=$1 and entitlement_key=$2`, [org, k]))[0];
  await T('recompute: active Growth contract grants plan rights as derived source plan:growth', async () => {
    await su(`update public.organization_contracts set plan_name='growth', active=true, valid_until=now()+interval '1 year' where organization_id=$1`, [orgA]);
    for (const k of ['time_off', 'time_tracking', 'screening', 'academy', 'talent']) {
      const e = await ent(orgA, k); assert.ok(e?.active, k); assert.ok(e.sources.includes('plan:growth'), k);
    }
  });
  await T('recompute: plan change re-derives rights; Core drops Growth-only modules', async () => {
    await su(`update public.organization_contracts set plan_name='core' where organization_id=$1`, [orgA]);
    assert.equal((await ent(orgA, 'talent')).active, false, 'talent revoked on downgrade');
    assert.ok((await ent(orgA, 'time_off')).sources.includes('plan:core'));
  });
  await T('recompute: suspended contract revokes plan rights (fail-closed) but keeps manual launch grant', async () => {
    await su(`update public.organization_contracts set active=false where organization_id=$1`, [orgA]);
    assert.equal((await ent(orgA, 'time_off')).active, false);
    const perf = await ent(orgA, 'performance_reviews');
    assert.equal(perf.active, true, 'manual performance_reviews launch grant preserved');
    await su(`update public.organization_contracts set active=true, plan_name='growth' where organization_id=$1`, [orgA]);
    assert.equal((await ent(orgA, 'time_off')).active, true);
  });
  await T('recompute: legacy plan contributes nothing new', async () => {
    await su(`update public.organization_contracts set plan_name='enterprise' where organization_id=$1`, [orgA]);
    assert.equal((await ent(orgA, 'talent'))?.active ?? false, false);
    await su(`update public.organization_contracts set plan_name='growth' where organization_id=$1`, [orgA]);
  });

  // ---------------- Stripe TEST plan checkout ledger (20261120120000) ----------------
  const order = (uid, org, plan, seats, key) => as('authenticated', uid, `select public.commercial_plan_test_order_create($1,$2,$3,$4) r`, [org, plan, seats, key]).then(r => r[0].r);
  const apply = (evt, type, ord, sub, status, end = `now()+interval '1 year'`) => as('service_role', null, `select public.commercial_plan_test_apply($1,$2,$3,$4,$5,${end}) r`, [evt, type, ord, sub, status]).then(r => r[0].r);
  const k1 = '11111111-1111-4111-8111-111111111111', k2 = '22222222-2222-4222-8222-222222222222', k3 = '33333333-3333-4333-8333-333333333333';
  await T('plan order: legacy active contract blocks checkout (no double charge)', () => rejects(order(adminC, orgC, 'core', 10, k1), /LEGACY_CONTRACT_MIGRATION_REQUIRED/));
  await T('plan order: only owner/admin, min 5 seats, company paid plans only', async () => {
    await su(`update public.organization_contracts set active=false where organization_id=$1`, [orgC]);
    await rejects(order(adminB, orgC, 'core', 10, k1), /PLAN_FORBIDDEN/);
    await rejects(order(adminC, orgC, 'core', 4, k1), /PLAN_MIN_SEATS/);
    await rejects(order(adminC, orgC, 'personal_aprende', 10, k1), /PLAN_NOT_PURCHASABLE/);
    await rejects(order(adminC, orgC, 'empresa_free', 10, k1), /PLAN_NOT_PURCHASABLE/);
  });
  let ord1;
  await T('plan order: idempotent by request key; price = annual monthly x 12 per seat', async () => {
    ord1 = await order(adminC, orgC, 'core', 10, k1);
    assert.equal(ord1.unitAmountCents, 19 * 12 * 100); assert.equal(ord1.existing, false); assert.equal(ord1.existingSubscription, null);
    const again = await order(adminC, orgC, 'core', 10, k1); assert.equal(again.orderId, ord1.orderId); assert.equal(again.existing, true);
    await rejects(order(adminC, orgC, 'growth', 10, k1), /PLAN_REQUEST_KEY_REUSED/);
  });
  await T('plan order bind: only cs_test sessions, only the ordering admin', async () => {
    await rejects(as('authenticated', adminC, `select public.commercial_plan_test_order_bind($1,'cs_live_abc')`, [ord1.orderId]), /PLAN_TEST_SESSION_REQUIRED/);
    await rejects(as('authenticated', adminB, `select public.commercial_plan_test_order_bind($1,'cs_test_abc')`, [ord1.orderId]), /PLAN_FORBIDDEN/);
    assert.equal((await as('authenticated', adminC, `select public.commercial_plan_test_order_bind($1,'cs_test_abc') ok`, [ord1.orderId]))[0].ok, true);
  });
  await T('plan apply: service_role only', () =>
    rejects(as('authenticated', adminC, `select public.commercial_plan_test_apply('evt_x','t',$1,'sub_x','paid',now()+interval '1 year')`, [ord1.orderId]), /permission denied/));
  await T('plan apply: paid event activates contract and plan rights; replayed event is a no-op', async () => {
    const r = await apply('evt_paid1', 'checkout.session.completed', ord1.orderId, 'sub_test1', 'paid');
    assert.equal(r.applied, true);
    const [k] = await su(`select plan_name, seat_limit, active, reference from public.organization_contracts where organization_id=$1`, [orgC]);
    assert.deepEqual([k.plan_name, k.seat_limit, k.active, k.reference], ['core', 10, true, 'stripe-test:sub_test1']);
    assert.ok((await ent(orgC, 'time_off')).active);
    assert.equal((await apply('evt_paid1', 'checkout.session.completed', ord1.orderId, 'sub_test1', 'paid')).duplicate, true);
    assert.equal((await su(`select count(*)::int n from public.commercial_plan_test_events where event_id='evt_paid1'`))[0].n, 1);
  });
  await T('plan upgrade: new order on active plan contract returns the existing subscription (no second subscription)', async () => {
    await rejects(order(adminC, orgC, 'core', 10, k2), /PLAN_ALREADY_ACTIVE/);
    await rejects(order(adminC, orgC, 'core', 8, k2), /PLAN_ALREADY_ACTIVE|PLAN_SEAT_REDUCTION_AT_RENEWAL/);
    const up = await order(adminC, orgC, 'growth', 12, k2);
    assert.equal(up.existingSubscription, 'sub_test1');
    const r = await apply('evt_up1', 'customer.subscription.updated', up.orderId, 'sub_test1', 'paid');
    assert.equal(r.applied, true);
    const [k] = await su(`select plan_name, seat_limit from public.organization_contracts where organization_id=$1`, [orgC]);
    assert.deepEqual([k.plan_name, k.seat_limit], ['growth', 12]);
    assert.ok((await ent(orgC, 'talent')).active, 'growth rights after upgrade');
  });
  await T('plan apply: payment failure and cancellation deactivate the contract; rights revoked', async () => {
    const [{ id: upId }] = await su(`select id from public.commercial_plan_test_orders where request_key=$1`, [k2]);
    await apply('evt_fail1', 'invoice.payment_failed', upId, 'sub_test1', 'payment_failed');
    assert.equal((await su(`select active from public.organization_contracts where organization_id=$1`, [orgC]))[0].active, false);
    assert.equal((await ent(orgC, 'talent')).active, false);
    await apply('evt_ok2', 'customer.subscription.updated', upId, 'sub_test1', 'paid');
    assert.equal((await su(`select active from public.organization_contracts where organization_id=$1`, [orgC]))[0].active, true);
    await apply('evt_cancel1', 'customer.subscription.deleted', upId, 'sub_test1', 'canceled');
    assert.equal((await su(`select active from public.organization_contracts where organization_id=$1`, [orgC]))[0].active, false);
  });
  await T('plan apply: never overwrites a legacy contract; rejects mismatched subscription and bad events', async () => {
    const legacyOrder = await order(adminC, orgC, 'core', 6, k3);
    await su(`update public.organization_contracts set reference='LEGACY-'||organization_id, active=true, plan_name='starter', valid_until=now()+interval '1 year' where organization_id=$1`, [orgC]);
    const r = await apply('evt_legacy1', 'checkout.session.completed', legacyOrder.orderId, 'sub_test9', 'paid');
    assert.equal(r.reason, 'legacy_contract_preserved');
    assert.equal((await su(`select plan_name from public.organization_contracts where organization_id=$1`, [orgC]))[0].plan_name, 'starter');
    await su(`update public.commercial_plan_test_orders set stripe_subscription_id='sub_test9' where id=$1`, [legacyOrder.orderId]);
    await rejects(apply('evt_mis1', 'customer.subscription.updated', legacyOrder.orderId, 'sub_other', 'paid'), /PLAN_SUBSCRIPTION_MISMATCH/);
    await rejects(apply('bad_event', 't', legacyOrder.orderId, 'sub_test9', 'paid'), /PLAN_EVENT_INVALID/);
    assert.equal((await su(`select count(*)::int n from public.commercial_plan_test_events where event_id='evt_mis1'`))[0].n, 0, 'failed event not recorded: Stripe can retry');
  });
  await T('plan orders RLS: admin of the org reads its orders; others read none', async () => {
    assert.ok((await as('authenticated', adminC, `select id from public.commercial_plan_test_orders`)).length >= 1);
    assert.equal((await as('authenticated', adminB, `select id from public.commercial_plan_test_orders where organization_id=$1`, [orgC])).length, 0);
    await rejects(as('authenticated', adminC, `select * from public.commercial_plan_test_events`), /permission denied/);
  });

  // Direct reads issued by the new screens (app/desempeno/externos, app/screening) under RLS.
  const reads = {
    members: [`select user_id from public.organization_memberships where organization_id=$1 and active`, [orgA]],
    organizations: [`select id from public.organizations where id=$1`, [orgA]],
    cycles: [`select id from public.perf_review_cycles where organization_id=$1`, [orgA]],
    invitations: [`select id from public.perf_external_invitations where cycle_id=$1`, [cycleA]],
    cases: [`select id from public.screening_cases where organization_id=$1`, [orgA]],
    audit: [`select id from public.screening_audit_events where organization_id=$1`, [orgA]],
  };
  for (const [k, [sql, a]] of Object.entries(reads))
    await T(`screen read ${k}: admin A sees rows, admin B (other org) sees none`, async () => {
      assert.ok((await as('authenticated', adminA, sql, a)).length > 0);
      assert.equal((await as('authenticated', adminB, sql, a)).length, 0);
    });

  for (const [s, n] of results) console.log(s, n);
  console.log(`FUNCTIONAL pass=${pass} fail=${fail}`);
}
