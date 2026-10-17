/**
 * Frente 1 — isolated SQL integration gate. No Supabase URL or remote database.
 * Run with repository dependencies installed:
 *   node scripts/identity-invitation-db-check.mjs
 * This proves sequential database transitions and rollback using in-memory PGlite;
 * concurrent-client ordering still requires a real two-session PostgreSQL test.
 */
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const db = new PGlite();
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const A = id(100), B = id(101), ownerA = id(1), ownerB = id(2), learnerA = id(3), delegateA = id(4);
const invite = { one: id(201), other: id(202), accepted: id(203), revoked: id(204), expired: id(205), rollback: id(206), delegated: id(207), partialUser: id(208), partialTime: id(209), disabledActor: id(210), withdrawnGrant: id(211), inactiveOrg: id(212) };
let count = 0;
const check = async (name, fn) => {
  await fn();
  count++;
  console.log('PASS', name);
};
const revokedState = async invitationId => (await db.query(
  'select revoked_at,revoked_by,accepted_at from public.organization_invitations where id=$1', [invitationId]
)).rows[0];
const auditCount = async invitationId => Number((await db.query(
  "select count(*)::int count from public.organization_audit_log where action='invitation_revoked' and metadata->>'invitation'=$1", [invitationId]
)).rows[0].count);
const revoke = (org, actor, invitationId) => db.query(
  'select public.revoke_company_invitation($1,$2,$3)', [org,actor,invitationId]
);
const denied = async fn => {
  let rejected = false;
  try { await fn(); } catch { rejected = true; }
  assert.equal(rejected,true,'the database operation must fail');
};

try {
  // Synthetic schema only; do not fetch, mutate or access any external database.
  await db.exec(`
    create role authenticated;
    create role service_role;
    create table public.organizations(id uuid primary key, active boolean not null default true);
    create table public.profiles(id uuid primary key, status text not null, role text not null);
    create table public.organization_memberships(
      organization_id uuid not null, user_id uuid not null,
      active boolean not null, role text not null,
      primary key(organization_id,user_id)
    );
    create table public.organization_team_grants(
      organization_id uuid not null, team_id uuid not null, user_id uuid not null,
      can_invite boolean not null default false,
      primary key(organization_id,team_id,user_id)
    );
    create table public.organization_invitations(
      id uuid primary key,organization_id uuid not null,
      team_id uuid,created_by uuid not null,accepted_at timestamptz,
      accepted_user_id uuid, revoked_at timestamptz, revoked_by uuid,
      expires_at timestamptz not null
    );
    create table public.organization_audit_log(
      id bigint generated always as identity primary key,
      organization_id uuid not null,actor_id uuid not null,
      action text not null,metadata jsonb not null default '{}'
    );
    create function public.company_can_invite(p_org uuid,p_actor uuid,p_team uuid)
    returns boolean language sql stable set search_path to '' as $f$
      select exists(select 1 from public.profiles p where p.id=p_actor and p.status='active' and p.role in ('owner','admin'))
        or exists(select 1 from public.organization_memberships m join public.profiles p on p.id=m.user_id
          where m.organization_id=p_org and m.user_id=p_actor and m.active and p.status='active'
            and (m.role in ('owner','admin') or exists(
              select 1 from public.organization_team_grants g
                where g.organization_id=p_org and g.team_id=p_team and g.user_id=p_actor and g.can_invite)));
    $f$;
    -- Model existing narrowly granted RPC before CREATE OR REPLACE.
    create function public.revoke_company_invitation(p_org uuid,p_actor uuid,p_invite uuid)
    returns void language plpgsql set search_path to '' as $f$ begin null; end $f$;
    revoke all on function public.revoke_company_invitation(uuid,uuid,uuid) from public;
    grant execute on function public.revoke_company_invitation(uuid,uuid,uuid) to service_role;
  `);

  await db.query('insert into public.organizations(id) values($1),($2)', [A,B]);
  await db.query("insert into public.profiles(id,status,role) values($1,'active','learner'),($2,'active','learner'),($3,'active','learner'),($4,'active','learner')", [ownerA, ownerB, learnerA, delegateA]);
  await db.query("insert into public.organization_memberships(organization_id,user_id,active,role) values($1,$2,true,'owner'),($3,$4,true,'owner'),($1,$5,true,'learner'),($1,$6,true,'learner')", [A,ownerA,B,ownerB,learnerA,delegateA]);
  await db.query('insert into public.organization_team_grants(organization_id,team_id,user_id,can_invite) values($1,$2,$3,true)',[A,id(301),delegateA]);
  for (const [key, org, creator, fields] of [
    ['one',A,ownerA,{}],['other',B,ownerB,{}],
    ['accepted',A,ownerA,{accepted_at:'2026-10-15T00:00:00Z',accepted_user_id:learnerA}],
    ['revoked',A,ownerA,{revoked_at:'2026-10-15T00:00:00Z',revoked_by:ownerA}],
    ['expired',A,ownerA,{expires_at:'2020-01-01T00:00:00Z'}],
    ['rollback',A,ownerA,{}],['delegated',A,delegateA,{team_id:id(301)}],
    ['partialUser',A,ownerA,{accepted_user_id:learnerA}],
    ['partialTime',A,ownerA,{accepted_at:'2026-10-15T00:00:00Z'}],
    ['disabledActor',A,ownerA,{}],['withdrawnGrant',A,delegateA,{team_id:id(301)}],
    ['inactiveOrg',A,ownerA,{}],
  ]) {
    await db.query(`insert into public.organization_invitations
      (id,organization_id,created_by,accepted_at,accepted_user_id,revoked_at,revoked_by,expires_at,team_id)
      values($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
      [invite[key],org,creator,fields.accepted_at??null,fields.accepted_user_id??null,
        fields.revoked_at??null,fields.revoked_by??null,fields.expires_at??'2099-01-01T00:00:00Z',fields.team_id??null]);
  }

  const draft = readFileSync(new URL('../docs/identity-access/sql/20261016_revoke_company_invitation_atomic.DRAFT.sql',import.meta.url),'utf8');
  await db.exec(draft);
  await check('CREATE OR REPLACE retains narrow execute privileges',async()=>{
    const result=await db.query(`select
      has_function_privilege('authenticated','public.revoke_company_invitation(uuid,uuid,uuid)','EXECUTE') auth,
      has_function_privilege('service_role','public.revoke_company_invitation(uuid,uuid,uuid)','EXECUTE') service,
      p.prosecdef definer from pg_proc p where p.oid='public.revoke_company_invitation(uuid,uuid,uuid)'::regprocedure`);
    assert.deepEqual(result.rows,[{auth:false,service:true,definer:false}]);
  });
  await check('owner revocation records actor and exactly one audit entry',async()=>{
    await revoke(A,ownerA,invite.one);
    const state=await revokedState(invite.one);
    assert.ok(state.revoked_at);
    assert.equal(state.revoked_by,ownerA);
    assert.equal(await auditCount(invite.one),1);
  });
  await check('repeating revocation fails without duplicate audit',async()=>{
    await denied(()=>revoke(A,ownerA,invite.one));
    assert.equal(await auditCount(invite.one),1);
  });
  await check('cross-tenant and unauthorized actors never revoke',async()=>{
    await denied(()=>revoke(A,ownerB,invite.rollback));
    await denied(()=>revoke(A,learnerA,invite.rollback));
    await denied(()=>revoke(A,ownerA,invite.other));
    assert.equal((await revokedState(invite.rollback)).revoked_at,null);
    assert.equal((await revokedState(invite.other)).revoked_at,null);
  });
  await check('accepted, expired and already-revoked invitations cannot be re-revoked',async()=>{
    for (const key of ['accepted','expired','revoked']) await denied(()=>revoke(A,ownerA,invite[key]));
    for (const key of ['accepted','expired','revoked']) assert.equal(await auditCount(invite[key]),0);
  });
  await check('partial acceptance states are both protected by the SQL under row lock',async()=>{
    for(const key of ['partialUser','partialTime']){
      await denied(()=>revoke(A,ownerA,invite[key]));
      const state=await revokedState(invite[key]);
      assert.equal(state.revoked_at,null);
      assert.equal(await auditCount(invite[key]),0);
    }
  });
  await check('delegated team invitation honors company_can_invite and ownership',async()=>{
    await revoke(A,delegateA,invite.delegated);
    assert.equal(await auditCount(invite.delegated),1);
  });
  await check('withdrawn delegated grant cannot revoke an existing team invite',async()=>{
    await db.query('delete from public.organization_team_grants where organization_id=$1 and team_id=$2 and user_id=$3',[A,id(301),delegateA]);
    await denied(()=>revoke(A,delegateA,invite.withdrawnGrant));
    assert.equal((await revokedState(invite.withdrawnGrant)).revoked_at,null);
    assert.equal(await auditCount(invite.withdrawnGrant),0);
  });
  await check('suspending actor profile revokes their ability to revoke invitation',async()=>{
    await db.query("update public.profiles set status='suspended' where id=$1",[ownerA]);
    try {
      await denied(()=>revoke(A,ownerA,invite.disabledActor));
      assert.equal((await revokedState(invite.disabledActor)).revoked_at,null);
      assert.equal(await auditCount(invite.disabledActor),0);
    } finally {
      await db.query("update public.profiles set status='active' where id=$1",[ownerA]);
    }
    await revoke(A,ownerA,invite.disabledActor);
    assert.equal(await auditCount(invite.disabledActor),1);
  });
  await check('inactive organization cannot revoke invitations',async()=>{
    await db.query('update public.organizations set active=false where id=$1',[A]);
    try {
      await denied(()=>revoke(A,ownerA,invite.inactiveOrg));
      assert.equal((await revokedState(invite.inactiveOrg)).revoked_at,null);
      assert.equal(await auditCount(invite.inactiveOrg),0);
    } finally {
      await db.query('update public.organizations set active=true where id=$1',[A]);
    }
  });
  await check('audit failure rolls back the invitation state in the same transaction',async()=>{
    await db.exec(`
      create function public.identity_test_fail_audit() returns trigger language plpgsql as $f$
      begin if new.metadata->>'invitation'='${invite.rollback}' then raise exception 'FAKE_AUDIT_FAILURE'; end if;
      return new; end $f$;
      create trigger identity_test_fail_audit before insert on public.organization_audit_log
      for each row execute function public.identity_test_fail_audit();
    `);
    await denied(()=>revoke(A,ownerA,invite.rollback));
    assert.equal((await revokedState(invite.rollback)).revoked_at,null);
    assert.equal(await auditCount(invite.rollback),0);
    await db.exec('drop trigger identity_test_fail_audit on public.organization_audit_log; drop function public.identity_test_fail_audit();');
    await revoke(A,ownerA,invite.rollback);
    assert.equal(await auditCount(invite.rollback),1);
  });
  await check('other organization owner may revoke only their own company invitation',async()=>{
    await revoke(B,ownerB,invite.other);
    assert.equal(await auditCount(invite.other),1);
  });
  console.log(`Identity invitation isolated database checks: ${count}/12 passed`);
} finally {
  await db.close();
}
