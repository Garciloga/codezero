import {PGlite} from "@electric-sql/pglite";
import {readFileSync} from "node:fs";
import assert from "node:assert/strict";

const uuid = n => "00000000-0000-4000-8000-" + String(n).padStart(12,"0");
const A=uuid(101),B=uuid(102),admin=uuid(1),other=uuid(2),learner=uuid(3),verified=uuid(4),unverified=uuid(5),identityInvitation=uuid(951);
const db=new PGlite();
let checks=0;
const check=(ok,why)=>{assert.ok(ok,why);checks++};
const denied=async(op,why)=>{await assert.rejects(op,undefined,why);checks++};
const deniedPermission=async(op,why)=>{
 await assert.rejects(op,error=>error?.code==="42501",why);
 checks++;
};
const act=async(id)=>db.query("select set_config('request.jwt.claim.sub',$1,false)",[id]);
try {
 await db.exec(
  "create role anon;create role authenticated;create role service_role bypassrls;"+
  "create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);"+
  "create function auth.uid() returns uuid language sql stable as $$"+
  "select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;"+
  "create table public.organizations(id uuid primary key,active boolean default true);"+
  "create table public.profiles(id uuid primary key,status text not null);"+
  "create table public.organization_memberships(organization_id uuid not null,user_id uuid not null,role text not null,active boolean not null,primary key(organization_id,user_id));"+
  "create table public.organization_invitations(id uuid primary key,organization_id uuid not null,email text not null,accepted_user_id uuid,accepted_at timestamptz,revoked_at timestamptz,expires_at timestamptz not null default now()+interval '7 days');"+
  "grant usage on schema public to authenticated;"
 );
 for(const [id,email] of [[admin,"owner@example.com"],[other,"other@example.com"],
    [learner,"learner@example.com"],[verified,"ana@example.com"]])
  await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,now())",[id,email]);
 await db.query("insert into auth.users(id,email,email_confirmed_at) values($1,$2,null)",
   [unverified,"ana@example.com"]);
 for(const org of [A,B])
  await db.query("insert into public.organizations(id) values($1)",[org]);
 for(const id of [admin,other,learner,verified,unverified])
  await db.query("insert into public.profiles(id,status) values($1,'active')",[id]);
 for(const [org,id,role] of [[A,admin,"owner"],[B,other,"admin"],[A,learner,"learner"],[A,verified,"learner"],[A,unverified,"learner"]])
  await db.query("insert into public.organization_memberships values($1,$2,$3,true)",[org,id,role]);
 for(const name of ["20261016_hr_records.DRAFT.sql","20261016_hr_workflows.DRAFT.sql","20261016_hr_identity_links.DRAFT.sql","20261016_hr_verified_identity.DRAFT.sql"])
  await db.exec(readFileSync(new URL("../docs/hr-employees/"+name,import.meta.url),"utf8"));
 await act(admin);await db.exec("set role authenticated");
 const created=await db.query("select public.hr_create_employee($1::uuid,'A1','Ana','ana@example.com','Analista','Ops','Norte','2026-01-01') as id",[A]);
 const employee=created.rows[0].id;
 check(!!employee,"individual insert works");
 const rows=[{code:"A2",fullName:"Luis",email:"luis@example.com",jobTitle:"Gerente",startDate:"2026-01-02"},
             {code:"A3",fullName:"Marta",email:"marta@example.com",jobTitle:"Analista",startDate:"2026-01-02"}];
 const imported=await db.query("select public.hr_import_employees($1::uuid,$2::jsonb) as ids",[A,JSON.stringify(rows)]);
 check(imported.rows[0].ids.length===2,"bulk import adds two records");
 await denied(()=>db.query("select public.hr_import_employees($1::uuid,$2::jsonb)",[A,JSON.stringify([
  {code:"A4",fullName:"Pedro",email:"pedro@example.com",jobTitle:"Analista",startDate:"2026-02-01"},rows[0]
 ])]),"duplicate import fails atomically");
 const count=(await db.query("select count(*)::int as n from public.hr_employee_records where organization_id=$1",[A])).rows[0].n;
 check(count===3,"failed batch leaves exactly 3 records");
 const summary=await db.query("select public.hr_employee_summary($1::uuid) as result",[A]);
 check(Number(summary.rows[0].result.people.total)===3,"workforce summary includes full roster");
 check(Number(summary.rows[0].result.movements.created)===3,"movement summary reconciles creations");
 await denied(()=>db.query("select public.hr_update_employee($1::uuid,$2::uuid,99,$3::jsonb)",
  [A,employee,JSON.stringify({jobTitle:"Supervisor"})]),"stale version denied");
 const updated=await db.query("select public.hr_update_employee($1::uuid,$2::uuid,1,$3::jsonb) as v",
  [A,employee,JSON.stringify({jobTitle:"Supervisor"})]);
 check(updated.rows[0].v===2,"edit increments version");
 const prepared=await db.query("select * from public.hr_request_invitation_intents($1::uuid,$2::uuid[])",[A,[employee]]);
 check(prepared.rows.length===1&&!!prepared.rows[0].request_id,"invitation intent persists");
 const auditRequest=await db.query(
  "select i.id as intent_id,e.id as event_id,e.data->>'requestId' as audit_request_id "+
  "from public.hr_invitation_intents i join public.hr_employee_events e on "+
  "e.id=i.source_event_id and e.organization_id=i.organization_id and e.employee_id=i.employee_id "+
  "where i.organization_id=$1 and i.employee_id=$2",
  [A,employee]);
 check(auditRequest.rows.length===1&&
  auditRequest.rows[0].audit_request_id===prepared.rows[0].request_id&&
  auditRequest.rows[0].intent_id===prepared.rows[0].request_id&&
  auditRequest.rows[0].event_id!==prepared.rows[0].request_id,
  "immutable HR event points to exact invitation intent id returned to Identity");
 await denied(()=>db.query("select * from public.hr_request_invitation_intents($1::uuid,$2::uuid[])",[A,[employee,uuid(999)]]),"missing employee rejects batch");
 // Test immutable history with elevated fixture privileges, not an ACL rejection.
 await db.exec("reset role");
 await denied(()=>db.exec("delete from public.hr_employee_events"),"historical ledger trigger rejects deletes");
 await denied(()=>db.exec("delete from public.hr_invitation_intents"),
  "durable invitation intentions cannot be rewritten or deleted");
 await denied(()=>db.exec("update public.hr_invitation_intents set status='requested'"),
  "durable invitation intentions cannot be updated even to the same state");
 // Identity-owned callback must only be invoked by a trusted server role.
 await db.exec("set role authenticated");
 await deniedPermission(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "HR administrator cannot authorize Identity acceptance");
 await deniedPermission(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,prepared.rows[0].request_id,identityInvitation]),
  "HR administrator cannot forge an Identity invitation handoff link");
 await db.exec("reset role");
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,prepared.rows[0].request_id,identityInvitation]),
  "unregistered identity invitation cannot be linked");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "unaccepted Identity invitation cannot activate HR employee");
 await db.exec("reset role");
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,expires_at) values($1,$2,$3,now()-interval '1 day')",
  [uuid(953),A,"ana@example.com"]);
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,accepted_user_id,accepted_at) values($1,$2,$3,$4,now()-interval '1 day')",
  [uuid(954),A,"ana@example.com",verified]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,prepared.rows[0].request_id,uuid(953)]),
  "expired unused Identity invitation cannot permanently bind an HR intent");
 await denied(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,prepared.rows[0].request_id,uuid(954)]),
  "already accepted Identity invitation predating HR intent cannot be linked");
 await db.exec("reset role");
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,accepted_user_id,accepted_at) values($1,$2,$3,$4,now())",
  [identityInvitation,A,"ana@example.com",verified]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "accepted Identity invitation without trusted intent link is rejected");
 // Simulate an accidental elevated write to the HR-owned table.
 // The composite FK, not just the guarded RPC, must catch tenant/employee
 // mismatches even if the caller has owner-level privileges.
 await db.exec("reset role");
 await assert.rejects(()=>db.query(
  "insert into public.hr_identity_invitation_links(intent_id,organization_id,employee_id,identity_invitation_id) values($1,$2,$3,$4)",
  [prepared.rows[0].request_id,A,imported.rows[0].ids[0],identityInvitation]),
  /foreign key constraint/);
 checks++;
 // The Identity ID foreign key alone cannot prove the invitation belongs to
 // this HR tenant or has the same email. Exercise the INSERT trigger as owner.
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,accepted_user_id,accepted_at) values($1,$2,$3,$4,now())",
  [uuid(955),B,"ana@example.com",verified]);
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,accepted_user_id,accepted_at) values($1,$2,$3,$4,now())",
  [uuid(956),A,"different@example.com",verified]);
 for (const invitationId of [uuid(955),uuid(956)]) {
  await assert.rejects(()=>db.query(
   "insert into public.hr_identity_invitation_links(intent_id,organization_id,employee_id,identity_invitation_id) values($1,$2,$3,$4)",
   [prepared.rows[0].request_id,A,employee,invitationId]),
   /HR_IDENTITY_INVITATION_MISMATCH/);
  checks++;
 }
 await db.exec("set role service_role");
 const linked=await db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid) as id",
  [A,employee,prepared.rows[0].request_id,identityInvitation]);
 check(linked.rows[0].id===identityInvitation,
  "trusted Identity adapter links exact invitation to durable HR intent");
 const linkedAgain=await db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid) as id",
  [A,employee,prepared.rows[0].request_id,identityInvitation]);
 check(linkedAgain.rows[0].id===identityInvitation,
  "same Identity-to-HR invitation link is idempotent");
 await db.exec("reset role");
 await db.query(
  "insert into public.organization_invitations(id,organization_id,email,accepted_user_id,accepted_at) values($1,$2,$3,$4,now())",
  [uuid(952),A,"ana@example.com",verified]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,prepared.rows[0].request_id,uuid(952)]),
  "linked Identity invitation cannot be silently replaced");
 // service_role can call the guarded RPC but cannot bypass it with direct DML.
 await deniedPermission(()=>db.exec("select * from public.hr_identity_invitation_links"),
  "service_role cannot read private HR Identity link records directly");
 await deniedPermission(()=>db.query(
  "insert into public.hr_identity_invitation_links(intent_id,organization_id,employee_id,identity_invitation_id) values($1,$2,$3,$4)",
  [uuid(987),A,employee,uuid(952)]),
  "service_role cannot bypass the Identity-link RPC via direct inserts");
 await deniedPermission(()=>db.exec("delete from public.hr_identity_invitation_links"),
  "service_role cannot delete private HR Identity links");
 await deniedPermission(()=>db.exec("update public.hr_identity_invitation_links set created_at=now()"),
  "service_role cannot directly rewrite private HR Identity links");
 // Use table-owner privileges to ensure these are rejected by the *trigger*,
 // not accidentally by table ACLs.
 await db.exec("reset role");
 await assert.rejects(()=>db.exec("delete from public.hr_identity_invitation_links"),
  /HR_HISTORY_IMMUTABLE/);
 checks++;
 await assert.rejects(()=>db.exec("update public.hr_identity_invitation_links set created_at=now()"),
  /HR_HISTORY_IMMUTABLE/);
 checks++;
 await assert.rejects(()=>db.exec("truncate table public.hr_identity_invitation_links"),
  /HR_HISTORY_IMMUTABLE/);
 checks++;
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_link_identity_invitation($1::uuid,$2::uuid,$3::uuid,$4::uuid)",
  [A,employee,uuid(997),identityInvitation]),
  "unknown HR intent cannot be linked");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"wrong@example.com"]),
  "trusted callback rejects mismatched email");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,unverified,"ana@example.com"]),
  "Identity email must actually be confirmed in Auth");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,uuid(999),identityInvitation,verified,"ana@example.com"]),
  "unrecognized invitation intent cannot be accepted");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [B,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "cross-tenant Identity acknowledgment is rejected");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,uuid(998),verified,"ana@example.com"]),
  "Identity invitation ID cannot be forged");
 // Authorization must be based on a still-valid recorded acceptance.
 await db.exec("reset role");
 await db.query("update public.organization_invitations set revoked_at=now() where id=$1",
  [identityInvitation]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "revoked Identity invitation cannot activate an employee");
 await db.exec("reset role");
 await db.query("update public.organization_invitations set revoked_at=null,accepted_at=now()-interval '1 day' where id=$1",
  [identityInvitation]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "Identity acceptance predating HR intention is not valid proof");
 await db.exec("reset role");
 await db.query("update public.organization_invitations set accepted_at=now(),expires_at=now()-interval '1 minute' where id=$1",[identityInvitation]);
 await db.exec("set role service_role");
 await denied(()=>db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6)",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]),
  "expired Identity invitation cannot activate HR employee");
 await db.exec("reset role");
 await db.query("update public.organization_invitations set accepted_at=now(),expires_at=now()+interval '7 days' where id=$1",[identityInvitation]);
 await db.exec("set role service_role");
 const acknowledged=await db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6) as v",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]);
 check(acknowledged.rows[0].v===4,"verified Identity acknowledgment activates pending employee");
 const retry=await db.query(
  "select public.hr_acknowledge_verified_identity($1::uuid,$2::uuid,$3::uuid,$4::uuid,$5::uuid,$6) as v",
  [A,employee,prepared.rows[0].request_id,identityInvitation,verified,"ana@example.com"]);
 check(retry.rows[0].v===acknowledged.rows[0].v,"verified callback retry is idempotent");
 await db.exec("set role authenticated");
 const term=await db.query("select public.hr_terminate_employee($1::uuid,$2::uuid,4,'voluntary_resignation','2026-10-16') as v",[A,employee]);
 check(term.rows[0].v===5,"termination version increments");
 const react=await db.query("select public.hr_reactivate_employee($1::uuid,$2::uuid,5) as v",[A,employee]);
 check(react.rows[0].v===6,"reactivation version increments");
 const events=(await db.query("select action from public.hr_license_events where employee_id=$1",[employee])).rows.map(x=>x.action);
 check(events.includes("release_at_renewal")&&events.includes("cancel_release"),"license releases only through events");
 const latest=await db.query("select * from public.hr_latest_lifecycle_versions($1::uuid,$2::uuid[])",[A,[employee]]);
 check(latest.rows.length===1&&latest.rows[0].latest_version===react.rows[0].v,
  "most recent lifecycle version is derived from state events");
 const routine=await db.query("select public.hr_update_employee($1::uuid,$2::uuid,$3::integer,$4::jsonb) as v",
  [A,employee,react.rows[0].v,JSON.stringify({jobTitle:"Gerente"})]);
 check(routine.rows[0].v===react.rows[0].v+1,"ordinary job change advances record version");
 const preserved=await db.query("select * from public.hr_latest_lifecycle_versions($1::uuid,$2::uuid[])",[A,[employee]]);
 check(preserved.rows[0].latest_version===react.rows[0].v,
  "ordinary job-title edit does not invalidate a valid reactivation signal");
 await act(other);
 const visible=(await db.query("select count(*)::int as n from public.hr_employee_records")).rows[0].n;
 check(visible===0,"second tenant sees zero first-tenant employees");
 await denied(()=>db.query("select public.hr_create_employee($1::uuid,'X1','X','x@example.com','X',null,null,'2026-01-01')",[A]),"other tenant write denied");
 await act(learner);
 await denied(()=>db.query("select public.hr_create_employee($1::uuid,'X2','X','x2@example.com','X',null,null,'2026-01-01')",[A]),"non-admin HR write denied");
 console.log("HR PGlite assertions passed:",checks);
}finally{await db.close();}
