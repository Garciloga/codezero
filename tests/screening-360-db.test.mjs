// Background Screening 360: applies the merged foundation + the platform migration on PGlite and checks
// roles, licensing, tenant/client isolation, consent gates, sensitive-check legal gating, idempotent
// billing, references, candidate portal, QA four-eyes, reports and integrations (never auto-active).
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID, createHash } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';

const U = () => randomUUID();
const mig = f => fs.readFileSync(new URL('../supabase/migrations/' + f, import.meta.url), 'utf8');

test('screening 360 platform: database contract', async () => {
  const db = new PGlite();
  const owner = U(), sup = U(), inv = U(), inv2 = U(), qa = U(), unlicensed = U(), ownerB = U(), clientUser = U(), outsider = U();
  const orgA = U(), orgB = U();
  await db.exec(`create role anon;create role authenticated;create role service_role;
  grant usage on schema public to anon,authenticated,service_role;
  create schema auth;create schema storage;create schema codezero_private;grant usage on schema codezero_private to authenticated,anon;
  create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;
  create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('email',nullif(current_setting('request.jwt.email',true),''))$$;
  grant usage on schema auth to authenticated,anon;grant execute on all functions in schema auth to authenticated,anon;
  create table auth.users(id uuid primary key);
  create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
  create table public.profiles(id uuid primary key,full_name text);
  create table public.organizations(id uuid primary key,name text);
  create table public.organization_memberships(organization_id uuid references public.organizations,user_id uuid,role text,active boolean not null default true,primary key(organization_id,user_id));
  create table public.test_entitled(organization_id uuid,user_id uuid);
  create function codezero_private.departure_access_allowed(p uuid) returns boolean language sql stable as $$select true$$;
  create function codezero_private.org_module_access(p_org uuid,p_user uuid,p_ent text) returns boolean language sql stable security definer set search_path='' as
   $$select p_ent='screening' and exists(select 1 from public.test_entitled e where e.organization_id=p_org and e.user_id=p_user)$$;`);
  for (const id of [owner, sup, inv, inv2, qa, unlicensed, ownerB, clientUser, outsider]) {
    await db.query('insert into auth.users values($1)', [id]);
    await db.query('insert into profiles values($1,$2)', [id, 'Persona ' + id.slice(0, 4)]);
  }
  await db.query(`insert into organizations values($1,'Investigadora A'),($2,'Investigadora B')`, [orgA, orgB]);
  await db.query(`insert into organization_memberships values($1,$2,'owner',true),($1,$3,'member',true),($1,$4,'member',true),($1,$5,'member',true),($1,$6,'member',true),($1,$7,'admin',true),($8,$9,'owner',true)`,
    [orgA, owner, sup, inv, inv2, qa, unlicensed, orgB, ownerB]);
  for (const u of [owner, sup, inv, inv2, qa]) await db.query('insert into test_entitled values($1,$2)', [orgA, u]);
  await db.query('insert into test_entitled values($1,$2)', [orgB, ownerB]);
  for (const f of ['20261118184000_screening_background_foundation.sql', '20261120090000_screening_evidence_and_redaction.sql',
    '20261120100000_screening_retention_sweep.sql', '20261215090000_screening_360_platform.sql']) await db.exec(mig(f));

  async function as(uid, sql, args = [], { role = 'authenticated', email = '' } = {}) {
    await db.exec('begin');
    try {
      await db.query(`select set_config('request.jwt.uid',$1,true),set_config('request.jwt.email',$2,true)`, [uid ?? '', email]);
      await db.exec('set local role ' + role);
      const r = await db.query(sql, args);
      await db.exec('commit');
      return r.rows;
    } catch (e) { await db.exec('rollback'); throw e; }
  }
  const one = async (...a) => Object.values((await as(...a))[0])[0];
  const fails = async (p, re) => { let err; try { await p; } catch (e) { err = e; } assert.ok(err, 'must fail'); if (re) assert.match(String(err.message), re); };

  // Roles: owner config; unlicensed admin denied; operator roles saved.
  assert.equal(await one(owner, `select codezero_private.screening_operator_role($1)`, [orgA]), 'owner');
  assert.equal(await one(unlicensed, `select codezero_private.screening_operator_role($1)`, [orgA]), null);
  await as(owner, `select screening_settings_save($1,'{"default_country":"MX","currency":"MXN","require_qa":true}'::jsonb)`, [orgA]);
  await as(owner, `select screening_operator_save($1,$2,'supervisor',true,30,'{}','{}')`, [orgA, sup]);
  await as(owner, `select screening_operator_save($1,$2,'investigator',true,1,'{}','{}')`, [orgA, inv]);
  await as(owner, `select screening_operator_save($1,$2,'investigator',true,5,'{}','{}')`, [orgA, inv2]);
  await as(owner, `select screening_operator_save($1,$2,'qa_reviewer',true,5,'{}','{}')`, [orgA, qa]);
  await fails(as(inv, `select screening_operator_save($1,$2,'admin',true,5,'{}','{}')`, [orgA, inv2]), /SCREENING_FORBIDDEN/);
  await fails(as(unlicensed, `select screening_settings_save($1,'{}'::jsonb)`, [orgA]), /SCREENING_FORBIDDEN/);

  // Sensitive checks are blocked without legal review; the policy itself refuses "allowed" without a basis.
  await fails(as(owner, `select screening_policy_save($1,'MX','criminal_record',true,null,null,null,null,false)`, [orgA]), /LEGAL_REVIEW_REQUIRED/);
  // Catalog without prices: usage ledger records pending_pricing, never invented amounts.
  await as(owner, `select screening_service_save($1,'id_mx','Identidad MX','identity','MX',null,'MXN',null,1,3,true)`, [orgA]);
  await as(owner, `select screening_service_save($1,'emp','Historial laboral','employment',null,null,'MXN',null,1,5,true)`, [orgA]);
  await as(owner, `select screening_service_save($1,'refs','Referencias','references',null,15000,'MXN',2000,1,5,true)`, [orgA]);
  const pkg = await one(owner, `select screening_package_save($1,null,'Básico',array['id_mx','emp','refs'],null,true)`, [orgA]);
  const client = await one(owner, `select screening_client_save($1,null,'Cliente Uno','RFC1','MX','c@uno.test',true,null)`, [orgA]);
  const client2 = await one(owner, `select screening_client_save($1,null,'Cliente Dos',null,'PE',null,true,null)`, [orgA]);
  // Idempotent credits.
  assert.equal(await one(owner, `select screening_credits_add($1,2,'pack-0001','test pack')`, [client]), true);
  assert.equal(await one(owner, `select screening_credits_add($1,2,'pack-0001','test pack')`, [client]), false);
  assert.equal((await db.query('select credit_balance from screening_clients where id=$1', [client])).rows[0].credit_balance, 2);

  const created = await one(owner, `select screening_case_create_v2($1,jsonb_build_object('name','Persona Uno','email','uno@test.dev','role','Analista','client_id',$2::text,'package_id',$3::text))`, [orgA, client, pkg]);
  const caseId = created.caseId, token = created.consentToken;
  await fails(as(owner, `select screening_case_create_v2($1,'{"name":"X Y","email":"x@y.dev","role":"Rol","country":"MX","checks":["criminal_record"]}'::jsonb)`, [orgA]), /CHECK_NOT_ALLOWED/);
  const ledger = (await db.query('select kind,status,credits from screening_usage_ledger where case_id=$1 order by service_code', [caseId])).rows;
  assert.equal(ledger.length, 3);
  assert.equal(ledger.filter(l => l.kind === 'credit_consumption').length, 2, 'two services consumed credits');
  assert.ok(ledger.some(l => l.kind === 'charge'), 'third service billed after credits exhausted');

  // Tenant isolation: org B owner sees nothing, cannot act.
  assert.equal((await as(ownerB, 'select id from screening_cases')).length, 0);
  await fails(as(ownerB, `select screening_check_record($1,'employment','{"state":"in_review"}'::jsonb)`, [caseId]), /SCREENING_FORBIDDEN/);

  // Consent gate.
  await fails(as(owner, `select screening_check_record($1,'employment','{"state":"in_review"}'::jsonb)`, [caseId]), /CONSENT_REQUIRED/);
  await as(null, `select screening_candidate_consent($1,'grant')`, [token], { role: 'anon' });
  const wf = (await db.query('select workflow_status,portal_expires_at from screening_cases where id=$1', [caseId])).rows[0];
  assert.equal(wf.workflow_status, 'pending_documents');
  assert.ok(wf.portal_expires_at);

  // Candidate portal: declarations validated by whitelist, no account needed.
  const emp = await one(null, `select screening_candidate_declaration($1,null,'employment','{"company":"ACME","position":"Analista","start_date":"2020-01-01","end_date":"2023-01-01"}'::jsonb)`, [token], { role: 'anon' });
  await fails(as(null, `select screening_candidate_declaration($1,null,'employment','{"religion":"x"}'::jsonb)`, [token], { role: 'anon' }), /INVALID_DECLARATION/);
  const portal = await one(null, 'select screening_candidate_portal($1)', [token], { role: 'anon' });
  assert.equal(portal.declarations.length, 1);
  await as(null, `select screening_candidate_privacy_request($1,'access','Quiero saber qué datos tienen')`, [token], { role: 'anon' });
  await as(null, `select screening_candidate_clarification($1,null,'Mi fecha de salida correcta es 2023-02-01')`, [token], { role: 'anon' });

  // Assignment: auto-assign picks least-loaded available investigator; investigator visibility is scoped.
  const assignee = await one(sup, 'select screening_case_auto_assign($1)', [caseId]);
  assert.ok([inv, inv2, sup].includes(assignee));
  await as(sup, 'select screening_case_assign($1,$2)', [caseId, inv]);
  assert.equal((await as(inv2, 'select id from screening_cases where id=$1', [caseId])).length, 0, 'other investigator cannot see assigned case');
  assert.equal((await as(inv, 'select id from screening_cases where id=$1', [caseId])).length, 1);

  // References: token flow with factual-only fields.
  const ref = await one(inv, `select screening_reference_create($1,$2,'Jefa Anterior','jefa@acme.test',null,'ACME')`, [caseId, emp]);
  await as(inv, 'select screening_reference_mark_sent($1,false)', [ref.referenceId]);
  const prev = await one(null, 'select screening_reference_preview($1)', [ref.token], { role: 'anon' });
  assert.equal(prev.declaredPosition, 'Analista');
  await fails(as(null, `select screening_reference_submit($1,'{"rating":5}'::jsonb)`, [ref.token], { role: 'anon' }), /INVALID_REFERENCE/);
  await as(null, `select screening_reference_submit($1,'{"position_confirmed":"yes","dates_confirmed":"partially","responsibilities_confirmed":"yes"}'::jsonb)`, [ref.token], { role: 'anon' });
  await as(inv, `select screening_contact_attempt_add($1,$2,'phone','reached','Confirmó por teléfono')`, [caseId, ref.referenceId]);
  await as(inv, `select screening_reference_verify($1,true,null)`, [ref.referenceId]);

  // Checks: discrepant requires note; then resolve all.
  await fails(as(inv, `select screening_check_record($1,'employment','{"state":"discrepant","source":"reference_contact","summary":"Fechas distintas"}'::jsonb)`, [caseId]), /INVALID_CHECK/);
  await as(inv, `select screening_check_record($1,'employment','{"state":"discrepant","source":"reference_contact","summary":"Referencia confirma puesto","discrepancy":"Salida en febrero, no enero"}'::jsonb)`, [caseId]);
  await as(inv, `select screening_check_record($1,'references','{"state":"verified","source":"reference_contact","summary":"Referencia respondió formulario"}'::jsonb)`, [caseId]);
  await fails(as(inv, 'select screening_case_submit_qa($1)', [caseId]), /CHECKS_UNRESOLVED/);
  await as(inv, `select screening_check_record($1,'identity','{"state":"verified","source":"official_document","summary":"INE revisada por analista"}'::jsonb)`, [caseId]);
  await fails(as(owner, 'select screening_case_finalize($1)', [caseId]), /QA_REQUIRED/);
  await as(inv, 'select screening_case_submit_qa($1)', [caseId]);
  await fails(as(inv, `select screening_case_qa_decide($1,true,null)`, [caseId]), /SCREENING_FORBIDDEN/);
  await as(qa, `select screening_case_qa_decide($1,true,null)`, [caseId]);
  assert.equal((await db.query('select workflow_status from screening_cases where id=$1', [caseId])).rows[0].workflow_status, 'completed');

  // Report with authenticity code; public verification exposes no personal data.
  const rep = await one(qa, `select screening_report_issue($1,'Alcance básico','Sin acceso a fuentes oficiales','standard')`, [caseId]);
  assert.match(rep.code, /^GS-[A-F0-9]{4}-[A-F0-9]{4}-[A-F0-9]{4}$/);
  const ver = await one(null, 'select screening_report_verify($1)', [rep.code], { role: 'anon' });
  assert.equal(ver.version, 1);
  assert.ok(!JSON.stringify(ver).includes('Persona Uno'));
  const snap = (await db.query('select snapshot from screening_reports where id=$1', [rep.reportId])).rows[0].snapshot;
  assert.ok(snap.checks.some(c => c.result === 'discrepant'));
  assert.ok(snap.checks.some(c => c.result === 'confirmed'));

  // Client portal: invite accept with matching email; client sees only its own client cases.
  const inviteTok = (await one(owner, `select screening_client_invite($1,'portal@cliente.test')`, [client])).token;
  await fails(as(clientUser, 'select screening_client_invite_accept($1)', [inviteTok], { email: 'otro@x.test' }), /EMAIL_MISMATCH/);
  await as(clientUser, 'select screening_client_invite_accept($1)', [inviteTok], { email: 'portal@cliente.test' });
  await one(owner, `select screening_case_create_v2($1,jsonb_build_object('name','Persona Dos','email','dos@test.dev','role','Rol','client_id',$2::text,'checks',jsonb_build_array('employment')))`, [orgA, client2]);
  const cp = await one(clientUser, 'select screening_client_portal()');
  assert.equal(cp.length, 1);
  assert.equal(cp[0].cases.length, 1, 'only cases of its own client');
  assert.equal(cp[0].cases[0].reports.length, 1);
  assert.equal((await as(clientUser, 'select id from screening_cases')).length, 0, 'client has no direct table access');
  const dl = await one(clientUser, 'select screening_report_download($1)', [rep.reportId]);
  assert.equal(dl.code, rep.code);
  await fails(as(outsider, 'select screening_report_download($1)', [rep.reportId]), /SCREENING_FORBIDDEN/);
  const req = await one(clientUser, `select screening_client_request_case($1,jsonb_build_object('name','Persona Tres','email','tres@test.dev','role','Rol','package_id',$2::text))`, [client, pkg]);
  assert.ok(req.caseId);

  // Bulk import with duplicate detection.
  const bulk = await one(owner, `select screening_case_bulk_create($1,'[{"name":"Bulk Uno","email":"b1@test.dev","role":"Rol"},{"name":"Dup","email":"dos@test.dev","role":"Rol"}]'::jsonb,array['employment'],null)`, [orgA]);
  assert.deepEqual(bulk.map(b => b.status), ['created', 'duplicate']);

  // Integrations never become active without legal reference, credential ref and a passing test.
  const integ = await one(owner, `select screening_integration_save($1,'{"adapter_key":"pe_reniec_authorized","name":"RENIEC (proveedor autorizado)","country":"PE","verification_type":"identity","provider":"Pendiente de contrato"}'::jsonb)`, [orgA]);
  await fails(as(owner, `select screening_integration_save($1,'{"adapter_key":"x_y_z","name":"X","verification_type":"identity","provider":"P","status":"active"}'::jsonb)`, [orgA]), /INVALID_INTEGRATION/);
  await fails(as(owner, 'select screening_integration_activate($1,true)', [integ]), /NOT_TESTED/);
  await as(owner, `select screening_integration_log($1,'connection_test',true,'ok')`, [integ]);
  await fails(as(owner, 'select screening_integration_activate($1,true)', [integ]), /NOT_AUTHORIZED/);

  // Metrics are aggregates.
  const m = await one(sup, `select screening_metrics($1,null,null)`, [orgA]);
  assert.ok(m.requested >= 4);
  await fails(as(inv, `select screening_metrics($1,null,null)`, [orgA]), /SCREENING_FORBIDDEN/);

  // Redaction cascade wipes extended dossier after withdrawal.
  const c3 = await one(owner, `select screening_case_create_v2($1,'{"name":"Persona Cuatro","email":"cuatro@test.dev","role":"Rol","checks":["employment"]}'::jsonb)`, [orgA]);
  await as(null, `select screening_candidate_consent($1,'grant')`, [c3.consentToken], { role: 'anon' });
  await as(null, `select screening_candidate_declaration($1,null,'education','{"institution":"UNI","degree":"Lic"}'::jsonb)`, [c3.consentToken], { role: 'anon' });
  await as(null, `select screening_candidate_consent($1,'withdraw')`, [c3.consentToken], { role: 'anon' });
  await as(owner, 'select screening_case_redact($1)', [c3.caseId]);
  assert.equal((await db.query('select count(*)::int n from screening_declarations where case_id=$1', [c3.caseId])).rows[0].n, 0);

  // Demo seed only for demo organizations.
  await fails(as(owner, 'select screening_demo_seed($1)', [orgA]), /DEMO_ONLY/);

  // Stripe credit checkout: orders open only for billing roles, credits issue once after reconciliation, refunds revert.
  await db.exec(mig('20261216090000_screening_credit_checkout.sql'));
  const bal = async () => (await db.query('select credit_balance from screening_clients where id=$1', [client])).rows[0].credit_balance;
  const before = await bal();
  await fails(as(outsider, `select screening_credit_order_open($1,'price_TESTabc123',10,50000,'mxn','test')`, [client]), /SCREENING_FORBIDDEN/);
  await fails(as(owner, `select screening_credit_order_open($1,'price_TESTabc123',10,50000,'mxn','live')`, [client]), /REAL_CHARGES_DISABLED/);
  const ord = await one(owner, `select screening_credit_order_open($1,'price_TESTabc123',10,50000,'mxn','test')`, [client]);
  assert.equal((await one(owner, `select screening_credit_order_open($1,'price_TESTabc123',10,50000,'mxn','test')`, [client])).orderId, ord.orderId, 'reuses pending order');
  await fails(as(owner, `select screening_credit_order_paid($1,'cs_test_1','pi_1',50000,'MXN')`, [ord.orderId]), /permission denied/);
  await as(null, `select screening_credit_order_session($1,'cs_test_1','pending')`, [ord.orderId], { role: 'service_role' });
  await fails(as(null, `select screening_credit_order_paid($1,'cs_test_1','pi_1',49999,'MXN')`, [ord.orderId], { role: 'service_role' }), /RECONCILIATION_MISMATCH/);
  assert.equal(await one(null, `select screening_credit_order_paid($1,'cs_test_1','pi_1',50000,'MXN')`, [ord.orderId], { role: 'service_role' }), true);
  assert.equal(await one(null, `select screening_credit_order_paid($1,'cs_test_1','pi_1',50000,'MXN')`, [ord.orderId], { role: 'service_role' }), false, 'webhook replay is a no-op');
  assert.equal(await bal(), before + 10);
  assert.equal((await db.query(`select status from screening_usage_ledger where idempotency_key='stripe:cs_test_1'`)).rows[0].status, 'test');
  assert.equal(await one(null, `select screening_credit_order_refunded('pi_1')`, [], { role: 'service_role' }), 10);
  assert.equal(await one(null, `select screening_credit_order_refunded('pi_1')`, [], { role: 'service_role' }), 0);
  assert.equal(await bal(), before);
  // Token hash matches the foundation format.
  assert.equal(createHash('sha256').update(token).digest('hex'), (await db.query('select token_sha256 from screening_cases where id=$1', [caseId])).rows[0].token_sha256);
});
