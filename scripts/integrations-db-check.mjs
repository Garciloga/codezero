// RV-3 · Connect avanzado: runs the three RV-3 migrations on PGlite with two companies. Existing invitation and
// offboarding functions are stubbed with their contracts (seats, permissions) to check the SCIM orchestration.
import {PGlite} from '@electric-sql/pglite';import fs from 'node:fs';import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const db=new PGlite();
const [owner,admin2,manager,ana,outsider]=Array.from({length:5},()=>randomUUID());const org=randomUUID(),other=randomUUID();
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;grant usage on schema public to service_role,anon,authenticated;
create schema auth;create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.uid',true),'')::uuid$$;grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
create schema codezero_private;grant usage on schema codezero_private to authenticated;
create table public.profiles(id uuid primary key,status text);create table public.organizations(id uuid primary key,name text default 'Empresa',active boolean default true);
create table public.organization_memberships(organization_id uuid references organizations(id),user_id uuid,display_name text,role text,active boolean default true,job_title text,member_kind text default 'employee',reports_to uuid,primary key(organization_id,user_id));
grant select on public.organization_memberships to authenticated;
create table codezero_private.organization_access(organization_id uuid,viewer_id uuid,target_id uuid,can_manage boolean);grant select on codezero_private.organization_access to authenticated;
create table public.organization_audit_log(id uuid primary key default gen_random_uuid(),organization_id uuid,actor_id uuid,target_id uuid,action text,metadata jsonb,created_at timestamptz default now());
create table public.learning_activity_catalog(id bigint primary key,title text,active boolean,competencies text[]);
create table public.notices(user_id uuid,dedupe text,title text,unique(user_id,dedupe));
create function public.notify_in_app(p_user uuid,p_dedupe text,p_category text,p_title text,p_href text) returns uuid language sql as $$insert into public.notices values(p_user,p_dedupe,p_title) on conflict do nothing returning gen_random_uuid()$$;
create table public.ops_schedules(kind text primary key,every_minutes int,offset_minutes int,priority int,enabled boolean);create table public.ops_jobs(kind text,dedupe_key text unique,payload jsonb);
create function public.ops_enqueue(p_kind text,p_dedupe text,p_payload jsonb default '{}'::jsonb,p_priority integer default 100) returns uuid language sql as $$insert into public.ops_jobs values(p_kind,p_dedupe,p_payload) on conflict do nothing returning gen_random_uuid()$$;
create table public.organization_credentials(id uuid primary key,organization_id uuid,name text,active boolean,description text default 'Descripción');
create table public.organization_credential_awards(id uuid primary key default gen_random_uuid(),credential_id uuid,organization_id uuid,user_id uuid,expires_at timestamptz,revoked_at timestamptz,superseded_at timestamptz,awarded_at timestamptz default now());
create table public.emails(user_id uuid primary key,email text);
create function codezero_private.company_verified_email(p uuid) returns text language sql stable as $$select email from public.emails where user_id=p$$;
create table public.organization_invitations(id uuid primary key default gen_random_uuid(),organization_id uuid,email text,role text,accepted_user_id uuid,accepted_at timestamptz,revoked_at timestamptz,expires_at timestamptz default now()+interval '7 days');
create table public.seats(organization_id uuid primary key,lim int);
create function public.create_company_invitation(p_org uuid,p_actor uuid,p_email text,p_role text,p_reports uuid,p_team uuid) returns uuid language plpgsql as $$declare i uuid;begin
 if (select count(*) from public.organization_memberships where organization_id=p_org and active)+(select count(*) from public.organization_invitations where organization_id=p_org and accepted_at is null and revoked_at is null)>=(select lim from public.seats where organization_id=p_org) then raise exception 'SEAT_LIMIT';end if;
 insert into public.organization_invitations(organization_id,email,role) values(p_org,p_email,p_role) returning id into i;return i;end$$;
create function public.revoke_company_invitation(p_org uuid,p_actor uuid,p_invite uuid) returns void language sql as $$update public.organization_invitations set revoked_at=now() where id=p_invite and organization_id=p_org$$;
create function public.offboard_company_member(p_org uuid,p_actor uuid,p_target uuid,p_successor uuid,p_reason text) returns void language sql as $$update public.organization_memberships set active=false where organization_id=p_org and user_id=p_target$$;`);
for(const u of [owner,admin2,manager,ana,outsider])await db.query(`insert into profiles values($1,'active')`,[u]);
await db.query(`insert into organizations(id) values($1),($2)`,[org,other]);await db.query(`insert into seats values($1,5),($2,10)`,[org,other]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role) values($1,$2,'Olga','owner'),($1,$3,'Adán','admin'),($1,$4,'Mara','manager'),($1,$5,'Ana','learner'),($6,$7,'Otro','owner')`,[org,owner,admin2,manager,ana,other,outsider]);
await db.query(`insert into emails values($1,'ana@acme.mx')`,[ana]);
for(const f of ['20261026090000_rv3_talent_core.sql','20261026100000_rv3_passport_connect.sql','20261026110000_rv3_integrations.sql'])await db.exec(fs.readFileSync(new URL('../supabase/migrations/'+f,import.meta.url),'utf8'));
const q=async(sql,args)=>(await db.query(sql,args)).rows[0];const h=c=>c.repeat(64);

// SCIM tokens and authentication
await assert.rejects(()=>q(`select create_scim_token($1,$2,$3,'scim_abcdef')`,[org,manager,h('a')]),/FORBIDDEN/);
await q(`select create_scim_token($1,$2,$3,'scim_abcdef')`,[org,admin2,h('a')]);
assert.equal((await q(`select organization_id from authenticate_scim_token($1)`,[h('a')])).organization_id,org);
await db.query(`update organization_memberships set role='learner' where user_id=$1`,[admin2]);
assert.equal((await db.query(`select * from authenticate_scim_token($1)`,[h('a')])).rows.length,0,'token stops when its creator loses admin');
await db.query(`update organization_memberships set role='admin' where user_id=$1`,[admin2]);
console.log('PASS SCIM tokens: owner/admin only, authenticate by hash, deactivated if creator loses admin');

// Provisioning: existing member links, new person gets an invitation, seats respected, deprovision offboards/revokes
const anaId=(await q(`select scim_upsert_identity($1,$2,'ANA@acme.mx','e-1','Ana R',true) id`,[org,owner])).id;
assert.equal((await q(`select user_id,invitation_id from scim_identities where id=$1`,[anaId])).user_id,ana);
const newId=(await q(`select scim_upsert_identity($1,$2,'leo@acme.mx','e-2','Leo',true) id`,[org,owner])).id;
const inv=(await q(`select invitation_id from scim_identities where id=$1`,[newId])).invitation_id;assert.ok(inv);
assert.equal((await q(`select scim_upsert_identity($1,$2,'leo@acme.mx','e-2','Leo',true) id`,[org,owner])).id,newId);
assert.equal((await q(`select count(*)::int n from organization_invitations where email='leo@acme.mx'`)).n,1,'idempotent');
await assert.rejects(()=>q(`select scim_upsert_identity($1,$2,'eva@acme.mx',null,null,true)`,[org,owner]),/SEAT_LIMIT/);
await assert.rejects(()=>q(`select scim_upsert_identity($1,$2,'x@acme.mx',null,null,true)`,[org,outsider]),/FORBIDDEN/);
await assert.rejects(()=>q(`select scim_upsert_identity($1,$2,'no-email',null,null,true)`,[org,owner]),/INVALID_INPUT/);
await q(`select scim_upsert_identity($1,$2,'leo@acme.mx',null,null,false)`,[org,owner]);
assert.ok((await q(`select revoked_at from organization_invitations where id=$1`,[inv])).revoked_at);
await q(`select scim_upsert_identity($1,$2,'ana@acme.mx',null,null,false)`,[org,owner]);
assert.equal((await q(`select active from organization_memberships where user_id=$1 and organization_id=$2`,[ana,org])).active,false);
console.log('PASS SCIM provisioning: links members, invites newcomers once, seats enforced, deprovision revokes or offboards');

// Webhooks
await assert.rejects(()=>q(`select define_org_webhook($1,$2,'X','https://127.0.0.1/hook','x'||repeat('a',30),'{member.left}')`,[org,owner]),/INVALID_INPUT/);
await assert.rejects(()=>q(`select define_org_webhook($1,$2,'X','https://intranet.local/hook','x'||repeat('a',30),'{member.left}')`,[org,owner]),/INVALID_INPUT/);
await assert.rejects(()=>q(`select define_org_webhook($1,$2,'X','https://user@hr.acme.mx/hook','x'||repeat('a',30),'{member.left}')`,[org,owner]),/INVALID_INPUT/);
await assert.rejects(()=>q(`select define_org_webhook($1,$2,'X','https://hr.acme.mx/hook','x'||repeat('a',30),'{member.left}')`,[org,manager]),/FORBIDDEN/);
const wh=(await q(`select define_org_webhook($1,$2,'RR. HH.','https://hr.acme.mx/hook','enc:'||repeat('a',30),'{member.joined,member.left,credential.awarded}') id`,[org,owner])).id;
await db.query(`delete from ops_jobs`);
await db.query(`update organization_memberships set active=false where user_id=$1 and organization_id=$2`,[manager,org]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role) values($1,$2,'Nuevo','learner')`,[org,randomUUID()]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role) values($1,$2,'Ajeno','learner')`,[other,randomUUID()]);
const jobs=(await db.query(`select payload from ops_jobs where kind='webhook.deliver' order by payload->>'event'`)).rows.map(r=>r.payload);
assert.deepEqual(jobs.map(j=>j.event),['member.joined','member.left']);assert.ok(jobs.every(j=>j.webhook===wh&&j.event_id));
await q(`select record_webhook_delivery($1,$2,'member.left','sent',200,null)`,[wh,jobs[1].event_id]);
await q(`select revoke_org_webhook($1,$2,$3)`,[org,owner,wh]);await db.query(`delete from ops_jobs`);
await db.query(`update organization_memberships set active=true where user_id=$1 and organization_id=$2`,[manager,org]);
assert.equal((await q(`select count(*)::int n from ops_jobs`)).n,0);
console.log('PASS webhooks: admin-only, blocks IP/local/userinfo hosts, emits per subscribed event only for own company, revocation stops emission');

// Native integrations, calendar busy import, SSO
const bi=(await q(`select define_native_integration($1,$2,'bamboohr','{"subdomain":"acme"}','enc:'||repeat('b',30)) id`,[org,owner])).id;
const bi2=(await q(`select define_native_integration($1,$2,'bamboohr','{"subdomain":"acme2"}','enc:'||repeat('c',30)) id`,[org,owner])).id;
assert.ok((await q(`select revoked_at from native_integrations where id=$1`,[bi])).revoked_at,'replacing revokes the previous one');
await q(`select revoke_native_integration($1,$2,$3)`,[org,owner,bi2]);assert.equal((await q(`select secret_enc from native_integrations where id=$1`,[bi2])).secret_enc,'0'.repeat(20));
await q(`select set_calendar_import($1,$2,'enc:'||repeat('d',30))`,[org,owner]);
const later=d=>new Date(Date.now()+d*86400000).toISOString();
assert.equal((await q(`select replace_calendar_busy($1,$2,$3,true) n`,[org,owner,JSON.stringify([{s:later(1),e:later(1.1)},{s:later(2),e:later(1)}])])).n,1);
assert.equal((await q(`select replace_calendar_busy($1,$2,$3,true) n`,[org,owner,JSON.stringify([{s:later(3),e:later(3.1)}])])).n,1);
assert.equal((await q(`select count(*)::int n from training_unavailability where user_id=$1 and source='calendar'`,[owner])).n,1);
await q(`select set_calendar_import($1,$2,null)`,[org,owner]);assert.equal((await q(`select count(*)::int n from training_unavailability where user_id=$1`,[owner])).n,0);
const partner=randomUUID();await db.query(`insert into profiles values($1,'active')`,[partner]);
await db.query(`insert into organization_memberships(organization_id,user_id,display_name,role,member_kind) values($1,$2,'Distribuidora','learner','partner')`,[org,partner]);
await db.query(`insert into emails values($1,'dist@socio.mx')`,[partner]);
assert.deepEqual((await db.query(`select email from partner_crm_rows($1)`,[org])).rows.map(r=>r.email),['dist@socio.mx'],'only partners go to the CRM');
const dom=(await q(`select add_sso_domain($1,$2,'acme.mx','garciloga-verify='||repeat('e',32)) id`,[org,owner])).id;
await assert.rejects(()=>q(`select add_sso_domain($1,$2,'acme.mx','garciloga-verify='||repeat('f',32))`,[other,outsider]));
await assert.rejects(()=>q(`select link_sso_provider('acme.mx',$1,true)`,[randomUUID()]),/NOT_FOUND/);
assert.equal((await q(`select sso_available('acme.mx') ok`)).ok,false);
await q(`select mark_sso_domain_verified($1,$2,$3)`,[org,owner,dom]);await q(`select link_sso_provider('ACME.mx',$1,true)`,[randomUUID()]);
assert.equal((await q(`select sso_available('acme.mx') ok`)).ok,true);
console.log('PASS integrations: one active per provider, revocation wipes secret, calendar busy replace/cleanup, SSO needs verified domain + platform link');

// RLS
const as=async uid=>db.exec(`reset role;set role authenticated;select set_config('request.jwt.uid','${uid}',false);`);
await as(outsider);for(const t of ['scim_tokens','scim_identities','organization_webhooks','native_integrations','organization_sso_domains'])assert.equal((await q(`select count(*)::int n from ${t}`)).n,0,t);
await as(owner);assert.ok((await q(`select count(*)::int n from scim_identities`)).n>0);
for(const s of ['select token_hash from scim_tokens','select secret_enc from organization_webhooks','select secret_enc from native_integrations','select url_enc from calendar_imports'])await assert.rejects(()=>db.query(s),s);
await assert.rejects(()=>db.query(`select scim_upsert_identity($1,$2,'z@acme.mx',null,null,true)`,[org,owner]));
await as(ana);assert.equal((await q(`select count(*)::int n from scim_identities`)).n,0);
console.log('PASS RLS: other company sees nothing, secrets never client-readable, no RPC for clients, learners see no integrations');
