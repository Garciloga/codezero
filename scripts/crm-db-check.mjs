/**
 * CRM-only database integration gate: ephemeral in-process PostgreSQL.
 * No network, Supabase project, production database or shared QA access.
 *
 * Run from repository root: node scripts/crm-db-check.mjs
 * Requires the repository's existing @electric-sql/pglite dependency.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { requireSqlState } from "./crm-sqlstate.mjs";

const db = new PGlite();
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const orgA = uid(100), orgB = uid(200);
let passed = 0;

async function actingAs(user,fn) {
  await db.exec(`begin; set local role authenticated; set local "request.jwt.claim.sub"='${user}';`);
  try {
    const result = await fn();
    await db.exec("commit");
    return result;
  } catch (error) {
    await db.exec("rollback");
    throw error;
  }
}
async function actingAsAnonymous(fn) {
  // No JWT user claim is set: verify the anon database role, not a
  // forged authenticated principal or an already active tenant.
  await db.exec("begin; set local role anon;");
  try {
    const result=await fn();
    await db.exec("commit");
    return result;
  } catch(error) {
    await db.exec("rollback");
    throw error;
  }
}
async function verified(label,operation) {
  await operation();
  passed++;
  console.log("PASS",label);
}
async function deniedWithSqlState(label,operation,expectedCode) {
  await requireSqlState(label,operation,expectedCode);
  passed++;
  console.log("PASS",label,"SQLSTATE",expectedCode);
}

try {
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create schema auth;
    grant usage on schema auth to authenticated,service_role;
    grant usage on schema public to anon,authenticated,service_role;
    create table auth.users(id uuid primary key,email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable
      as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
    -- Mirror relevant columns and actual status enum from 001_initial.sql.
    create type public.account_status as enum ('active','suspended','cancelled');
    create table public.profiles(
      id uuid primary key references auth.users(id),
      email text not null,
      status public.account_status not null default 'active'
    );
    create table public.organizations(
      id uuid primary key,
      name text not null,
      active boolean not null default true
    );
    -- Match the shared enterprise workspace's required membership columns
    -- and role allowlist; never allow impossible membership fixtures.
    create table public.organization_memberships(
      organization_id uuid not null references public.organizations(id),
      user_id uuid not null references auth.users(id),
      display_name text not null check(length(display_name) between 1 and 120),
      role text not null check(role in ('owner','admin','manager','supervisor','learner')),
      reports_to uuid,
      active boolean not null default true,
      primary key(organization_id,user_id),
      foreign key(organization_id,reports_to)
        references public.organization_memberships(organization_id,user_id),
      check(reports_to is null or reports_to<>user_id)
    );
  `);
  for (const n of [1,2,3,4,5]) {
    await db.query("insert into auth.users(id,email_confirmed_at) values($1,now())",[uid(n)]);
    await db.query("insert into public.profiles(id,email,status) values($1,$2,'active')",[uid(n),"crm-test-"+n+"@example.test"]);
  }
  await db.query("insert into public.organizations(id,name) values($1,'Compañía A'),($2,'Compañía B')",[orgA,orgB]);
  for (const [org,user,role] of [
    [orgA,uid(1),"owner"],[orgA,uid(2),"supervisor"],
    [orgA,uid(3),"learner"],[orgB,uid(4),"owner"],[orgA,uid(5),"manager"],
  ]) {
    await db.query("insert into public.organization_memberships(organization_id,user_id,role,display_name) values($1,$2,$3,$4)",[org,user,role,"CRM Test "+user.slice(-2)]);
  }
  await deniedWithSqlState("workspace fixture rejects undeclared roles",()=>db.query(
    "insert into public.organization_memberships(organization_id,user_id,role,display_name) values($1,$2,'unauthorized','Bad role')",
    [orgB,uid(3)]
  ),"23514");
  await deniedWithSqlState("workspace fixture requires membership display_name",()=>db.query(
    "insert into public.organization_memberships(organization_id,user_id,role) values($1,$2,'learner')",
    [orgB,uid(3)]
  ),"23502");
  for (const file of [
    "20261016110000_crm_enterprise_core.sql",
    "20261016120000_crm_success_renewals_reports.sql",
    "20261016130000_crm_leads_onboarding.sql",
    "20261016140000_crm_audit_transitions.sql",
    "20261016150000_crm_customer_evidence.sql",
    "20261016160000_crm_playbook_tasks.sql",
  ]) {
    await db.exec(readFileSync("supabase/migrations/"+file,"utf8"));
  }

  await verified("audit indexes and RLS exist in the disposable PostgreSQL catalog",async()=>{
    const indexes=(await db.query(
      "select indexname,indexdef from pg_indexes where schemaname='public' and tablename='crm_audit' and indexname in ('crm_audit_org_idx','crm_audit_entity_event_idx') order by indexname"
    )).rows;
    assert.equal(indexes.length,2);
    const definitions=new Map(indexes.map(row=>[row.indexname,row.indexdef]));
    assert.match(definitions.get("crm_audit_org_idx"),/\(organization_id, occurred_at DESC, id DESC\)/i);
    assert.match(definitions.get("crm_audit_entity_event_idx"),/\(organization_id, entity_type, event_type, occurred_at DESC, id DESC\)/i);
    const rls=(await db.query(
      "select relrowsecurity from pg_class where oid='public.crm_audit'::regclass"
    )).rows[0];
    assert.equal(rls.relrowsecurity,true);
  });

  await deniedWithSqlState("anonymous cannot read CRM leads",()=>actingAsAnonymous(()=>db.query(
    "select id from public.crm_leads"
  )),"42501");
  await deniedWithSqlState("anonymous cannot create CRM accounts",()=>actingAsAnonymous(()=>db.query(
    "insert into public.crm_accounts(organization_id,name,created_by) values($1,'Anónimo',$2)",
    [orgA,uid(1)]
  )),"42501");
  await deniedWithSqlState("anonymous cannot read CRM audit",()=>actingAsAnonymous(()=>db.query(
    "select id from public.crm_audit"
  )),"42501");
  await deniedWithSqlState("anonymous cannot call lead conversion RPC",()=>actingAsAnonymous(()=>db.query(
    "select public.crm_convert_lead($1,$2)",[orgA,uid(777)]
  )),"42501");

  const lead = (await actingAs(uid(1),()=>db.query(
    "insert into public.crm_leads(organization_id,company_name,contact_name,email,created_by) values($1,'Faro Labs','Ana Vega','ana@example.test',$2) returning id",
    [orgA,uid(1)]
  ))).rows[0].id;

  await verified("owner sees its own lead",async()=>{
    const rows=(await actingAs(uid(1),()=>db.query("select id from public.crm_leads"))).rows;
    assert.equal(rows.length,1);
    assert.equal(rows[0].id,lead);
  });
  await verified("other organization cannot read the lead",async()=>{
    assert.equal((await actingAs(uid(4),()=>db.query("select id from public.crm_leads"))).rows.length,0);
  });
  await verified("supervisor is read-only",async()=>{
    assert.equal((await actingAs(uid(2),()=>db.query("select id from public.crm_leads"))).rows.length,1);
  });
  await deniedWithSqlState("supervisor cannot add leads",()=>actingAs(uid(2),()=>db.query(
    "insert into public.crm_leads(organization_id,company_name,contact_name,created_by) values($1,'Empresa','Persona',$2)",
    [orgA,uid(2)]
  )),"42501");
  await verified("learner has no CRM access",async()=>{
    assert.equal((await actingAs(uid(3),()=>db.query("select id from public.crm_leads"))).rows.length,0);
  });
  await verified("deactivated membership loses CRM read and insert immediately",async()=>{
    await db.query("update public.organization_memberships set active=false where organization_id=$1 and user_id=$2",[orgA,uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,0);
    await deniedWithSqlState("disabled CRM manager cannot create lead",()=>actingAs(uid(5),()=>db.query(
      "insert into public.crm_leads(organization_id,company_name,contact_name,created_by) values($1,'Otro cliente','Persona Nuevo',$2)",
      [orgA,uid(5)]
    )),"42501");
    await deniedWithSqlState("deactivated member cannot invoke privileged CRM conversion",()=>actingAs(uid(5),()=>db.query(
      "select public.crm_convert_lead($1,$2)",[orgA,lead]
    )),"42501");
    await db.query("update public.organization_memberships set active=true where organization_id=$1 and user_id=$2",[orgA,uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,1);
  });
  await verified("disabled profile loses access even with an active membership",async()=>{
    await db.query("update public.profiles set status='suspended' where id=$1",[uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,0);
    await db.query("update public.profiles set status='active' where id=$1",[uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,1);
  });
  await verified("unconfirmed email blocks direct CRM reads and writes despite active role",async()=>{
    await db.query("update auth.users set email_confirmed_at=null where id=$1",[uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,0);
    await deniedWithSqlState("unconfirmed manager cannot insert CRM lead",()=>actingAs(uid(5),()=>db.query(
      "insert into public.crm_leads(organization_id,company_name,contact_name,created_by) values($1,'Empresa no verificada','Contacto',$2)",
      [orgA,uid(5)]
    )),"42501");
    await deniedWithSqlState("unconfirmed member cannot invoke privileged CRM conversion",()=>actingAs(uid(5),()=>db.query(
      "select public.crm_convert_lead($1,$2)",[orgA,lead]
    )),"42501");
    await db.query("update auth.users set email_confirmed_at=now() where id=$1",[uid(5)]);
    assert.equal((await actingAs(uid(5),()=>db.query("select id from public.crm_leads"))).rows.length,1);
  });
  await deniedWithSqlState("lead INSERT cannot forge a preconverted state",()=>actingAs(uid(1),()=>db.query(
    "insert into public.crm_leads(organization_id,company_name,contact_name,status,converted_at,converted_account_id,created_by) values($1,'Fake','Client','converted',now(),$2,$3)",
    [orgA,uid(101),uid(1)]
  )),"42501");
  await deniedWithSqlState("lead cannot bypass conversion by changing status",()=>actingAs(uid(1),()=>db.query(
    "update public.crm_leads set status='converted' where id=$1",[lead]
  )),"23514");
  await deniedWithSqlState("tenant B cannot convert tenant A lead",()=>actingAs(uid(4),()=>db.query(
    "select public.crm_convert_lead($1,$2)",[orgB,lead]
  )),"P0002");
  await deniedWithSqlState("foreign tenant cannot pass owner organization to lead conversion",()=>actingAs(uid(4),()=>db.query(
    "select public.crm_convert_lead($1,$2)",[orgA,lead]
  )),"42501");

  let account;
  await verified("conversion inserts one account and one contact atomically",async()=>{
    account=(await actingAs(uid(1),()=>db.query(
      "select public.crm_convert_lead($1,$2) as account",[orgA,lead]
    ))).rows[0].account;
    const contacts=(await actingAs(uid(1),()=>db.query(
      "select full_name,email from public.crm_contacts where organization_id=$1 and account_id=$2",[orgA,account]
    ))).rows;
    assert.equal(contacts.length,1);
    assert.equal(contacts[0].full_name,"Ana Vega");
  });
  await verified("conversion retry is idempotent",async()=>{
    const second=(await actingAs(uid(1),()=>db.query(
      "select public.crm_convert_lead($1,$2) as account",[orgA,lead]
    ))).rows[0].account;
    assert.equal(second,account);
    assert.equal((await actingAs(uid(1),()=>db.query("select id from public.crm_accounts"))).rows.length,1);
  });
  await verified("contact insertion failure rolls back the entire lead conversion",async()=>{
    const failedLead=(await actingAs(uid(1),()=>db.query(
      "insert into public.crm_leads(organization_id,company_name,contact_name,created_by) values($1,'Rollback Labs','Forzar reversión',$2) returning id",
      [orgA,uid(1)]
    ))).rows[0].id;
    const beforeAccounts=(await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as total from public.crm_accounts where organization_id=$1",[orgA]
    ))).rows[0].total;
    const beforeContacts=(await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as total from public.crm_contacts where organization_id=$1",[orgA]
    ))).rows[0].total;

    // Injection is restricted to this ephemeral test database. It fires after
    // the account INSERT but before the lead conversion UPDATE.
    await db.exec(`
      create function crm_private.crm_test_reject_contact()
      returns trigger language plpgsql security invoker set search_path = '' as $test$
      begin
        raise exception 'CRM_TEST_CONTACT_WRITE_BLOCKED' using errcode='P0001';
      end $test$;
      create trigger crm_test_reject_contact before insert on public.crm_contacts
      for each row when (NEW.full_name = 'Forzar reversión')
      execute function crm_private.crm_test_reject_contact();
    `);
    try {
      await deniedWithSqlState("failed contact creation cancels the lead conversion",()=>actingAs(uid(1),()=>db.query(
        "select public.crm_convert_lead($1,$2)",[orgA,failedLead]
      )),"P0001");
    } finally {
      await db.exec(`
        drop trigger crm_test_reject_contact on public.crm_contacts;
        drop function crm_private.crm_test_reject_contact();
      `);
    }
    const afterLead=(await actingAs(uid(1),()=>db.query(
      "select status,converted_account_id,converted_at from public.crm_leads where organization_id=$1 and id=$2",
      [orgA,failedLead]
    ))).rows[0];
    assert.equal(afterLead.status,"new");
    assert.equal(afterLead.converted_account_id,null);
    assert.equal(afterLead.converted_at,null);
    assert.equal((await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as total from public.crm_accounts where organization_id=$1",[orgA]
    ))).rows[0].total,beforeAccounts);
    assert.equal((await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as total from public.crm_contacts where organization_id=$1",[orgA]
    ))).rows[0].total,beforeContacts);
  });
  await verified("disqualified lead cannot be converted or create customer records",async()=>{
    const rejected=(await actingAs(uid(1),()=>db.query(
      "insert into public.crm_leads(organization_id,company_name,contact_name,created_by) values($1,'Sin encaje','Persona Nuevo',$2) returning id",
      [orgA,uid(1)]
    ))).rows[0].id;
    await actingAs(uid(1),()=>db.query(
      "update public.crm_leads set status='disqualified' where organization_id=$1 and id=$2",[orgA,rejected]
    ));
    await deniedWithSqlState("disqualified lead conversion is forbidden",()=>actingAs(uid(1),()=>db.query(
      "select public.crm_convert_lead($1,$2)",[orgA,rejected]
    )),"22023");
    assert.equal((await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as amount from public.crm_accounts where organization_id=$1",[orgA]
    ))).rows[0].amount,1);
  });
  await deniedWithSqlState("converted lead cannot revert to an unconverted status",()=>actingAs(uid(1),()=>db.query(
    "update public.crm_leads set status='qualified' where organization_id=$1 and id=$2",
    [orgA,lead]
  )),"23514");
  await verified("pipeline view preserves exact decimal types and tenant isolation",async()=>{
    await actingAs(uid(1),()=>db.query(
      "insert into public.crm_opportunities(organization_id,account_id,title,stage,amount_cents,currency,opportunity_type,created_by) values($1,$2,'New order','proposal',25000,'USD','new_business',$3)",
      [orgA,account,uid(1)]
    ));
    const view=(await actingAs(uid(1),()=>db.query(
      "select amount_cents,opportunity_count,currency from public.crm_pipeline_summary where organization_id=$1",[orgA]
    ))).rows[0];
    assert.equal(view.amount_cents,"25000");
    assert.equal(view.opportunity_count,"1");
    assert.equal(view.currency,"USD");
    assert.equal((await actingAs(uid(4),()=>db.query(
      "select * from public.crm_pipeline_summary where organization_id=$1",[orgA]
    ))).rows.length,0);
  });
  await verified("pipeline filters isolate stage, business type and currency per tenant",async()=>{
    await actingAs(uid(1),()=>db.query(
      "insert into public.crm_opportunities(organization_id,account_id,title,stage,opportunity_type,amount_cents,currency,created_by) values($1,$2,'Renovación ganada','won','renewal',12050,'MXN',$3)",
      [orgA,account,uid(1)]
    ));
    const mxn=(await actingAs(uid(1),()=>db.query(
      "select id,title,amount_cents::text as cents from public.crm_opportunities where organization_id=$1 and stage='won' and opportunity_type='renewal' and currency='MXN'",
      [orgA]
    ))).rows;
    assert.equal(mxn.length,1);
    assert.equal(mxn[0].cents,"12050");
    assert.equal((await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as count from public.crm_opportunities where organization_id=$1 and stage='proposal' and opportunity_type='new_business' and currency='USD'",
      [orgA]
    ))).rows[0].count,1);
    assert.equal((await actingAs(uid(4),()=>db.query(
      "select id from public.crm_opportunities where organization_id=$1 and stage='won' and opportunity_type='renewal' and currency='MXN'",
      [orgA]
    ))).rows.length,0);
  });
  await deniedWithSqlState("CRM opportunity currency constraints reject unsupported ISO codes",()=>actingAs(uid(1),()=>db.query(
    "insert into public.crm_opportunities(organization_id,account_id,title,amount_cents,currency,created_by) values($1,$2,'Moneda inválida',1234,'EUR',$3)",
    [orgA,account,uid(1)]
  )),"23514");
  await deniedWithSqlState("tenant B cannot create CRM accounts in tenant A",()=>actingAs(uid(4),()=>db.query(
    "insert into public.crm_accounts(organization_id,name,created_by) values($1,'Tenant spoof',$2)",
    [orgA,uid(4)]
  )),"42501");
  await deniedWithSqlState("FK prevents cross-tenant contacts",()=>actingAs(uid(4),()=>db.query(
    "insert into public.crm_contacts(organization_id,account_id,full_name,created_by) values($1,$2,'Intruso',$3)",
    [orgB,account,uid(4)]
  )),"23503");
  await deniedWithSqlState("CRM writers cannot update protected organization_id column",()=>actingAs(uid(1),()=>db.query(
    "update public.crm_accounts set organization_id=$1 where id=$2",[orgB,account]
  )),"42501");
  // The internal trigger is a second barrier even for privileged DB maintenance.
  await deniedWithSqlState("immutable tenant trigger blocks privileged organization_id change",()=>db.query(
    "update public.crm_accounts set organization_id=$1 where id=$2",[orgB,account]
  ),"P0001");

  const milestone=(await actingAs(uid(1),()=>db.query(
    "insert into public.crm_onboarding_milestones(organization_id,account_id,milestone_code,created_by) values($1,$2,'kickoff',$3) returning id",
    [orgA,account,uid(1)]
  ))).rows[0].id;
  await verified("completion timestamp is set and cleared by DB",async()=>{
    const completed=(await actingAs(uid(1),()=>db.query(
      "update public.crm_onboarding_milestones set status='done' where id=$1 returning status,completed_at",[milestone]
    ))).rows[0];
    assert.ok(completed.completed_at);
    const reopened=(await actingAs(uid(1),()=>db.query(
      "update public.crm_onboarding_milestones set status='pending' where id=$1 returning status,completed_at",[milestone]
    ))).rows[0];
    assert.equal(reopened.completed_at,null);
  });
  await deniedWithSqlState("duplicate milestone code is prevented",()=>actingAs(uid(1),()=>db.query(
    "insert into public.crm_onboarding_milestones(organization_id,account_id,milestone_code,created_by) values($1,$2,'kickoff',$3)",
    [orgA,account,uid(1)]
  )),"23505");
  await verified("tenant B cannot see onboarding",async()=>{
    assert.equal((await actingAs(uid(4),()=>db.query("select id from public.crm_onboarding_milestones"))).rows.length,0);
  });
  await verified("CRM playbooks create only tenant-owned tasks and are idempotent",async()=>{
    await actingAs(uid(1),()=>db.query(
      "update public.crm_accounts set renewal_on=current_date+15 where organization_id=$1 and id=$2",
      [orgA,account]
    ));
    await actingAs(uid(1),()=>db.query(
      "insert into public.crm_tasks(organization_id,account_id,title,due_on,created_by) values($1,$2,'Pendiente vencida',current_date-1,$3)",
      [orgA,account,uid(1)]
    ));
    // The overdue task is inserted first and the renewal task second.
    // A simulated failure on the second INSERT must roll back both tasks.
    await db.exec(`
      create function crm_private.crm_test_reject_renewal_task()
      returns trigger language plpgsql security invoker set search_path = '' as $test$
      begin
        raise exception 'CRM_TEST_SECOND_PLAYBOOK_TASK_FAILED' using errcode='P0001';
      end $test$;
      create trigger crm_test_reject_renewal_task before insert on public.crm_tasks
      for each row when (NEW.title = 'Preparar seguimiento de renovación')
      execute function crm_private.crm_test_reject_renewal_task();
    `);
    try {
      await deniedWithSqlState("second playbook task failure rolls back first generated task",()=>actingAs(uid(1),()=>db.query(
        "select public.crm_generate_playbook_tasks($1,$2)",[orgA,account]
      )),"P0001");
    } finally {
      await db.exec(`
        drop trigger crm_test_reject_renewal_task on public.crm_tasks;
        drop function crm_private.crm_test_reject_renewal_task();
      `);
    }
    assert.equal((await actingAs(uid(1),()=>db.query(
      "select count(*)::integer as total from public.crm_tasks where organization_id=$1 and account_id=$2 and automation_key is not null",
      [orgA,account]
    ))).rows[0].total,0);
    const first=(await actingAs(uid(1),()=>db.query(
      "select public.crm_generate_playbook_tasks($1,$2) as created",[orgA,account]
    ))).rows[0].created;
    assert.equal(first,2);
    const again=(await actingAs(uid(1),()=>db.query(
      "select public.crm_generate_playbook_tasks($1,$2) as created",[orgA,account]
    ))).rows[0].created;
    assert.equal(again,0);
    const rows=(await actingAs(uid(1),()=>db.query(
      "select automation_key from public.crm_tasks where organization_id=$1 and automation_key is not null",
      [orgA]
    ))).rows;
    assert.equal(rows.length,2);
  });
  await deniedWithSqlState("raw client cannot spoof a CRM automation key",()=>actingAs(uid(1),()=>db.query(
    "insert into public.crm_tasks(organization_id,account_id,title,automation_key,created_by) values($1,$2,'Falso','renewal:spoof',$3)",
    [orgA,account,uid(1)]
  )),"42501");
  await deniedWithSqlState("supervisor cannot run privileged playbooks",()=>actingAs(uid(2),()=>db.query(
    "select public.crm_generate_playbook_tasks($1,$2)",[orgA,account]
  )),"42501");
  await deniedWithSqlState("other tenant cannot trigger a CRM playbook",()=>actingAs(uid(4),()=>db.query(
    "select public.crm_generate_playbook_tasks($1,$2)",[orgA,account]
  )),"42501");
  await verified("audit is visible only to tenant A",async()=>{
    const a=(await actingAs(uid(1),()=>db.query("select id from public.crm_audit"))).rows;
    const b=(await actingAs(uid(4),()=>db.query("select id from public.crm_audit"))).rows;
    assert.ok(a.length>=6);
    assert.equal(b.length,0);
  });
  await verified("audit captures state change, not private notes or emails",async()=>{
    const change=(await actingAs(uid(1),()=>db.query(
      "select changes from public.crm_audit where entity_type='crm_onboarding_milestones' and changes ? 'status' order by id desc limit 1"
    ))).rows[0].changes;
    assert.equal(change.status.before,"done");
    assert.equal(change.status.after,"pending");
    assert.equal(JSON.stringify(change).includes("ana@example.test"),false);
  });
  await verified("verified CRM user can record adoption and feedback evidence",async()=>{
    await actingAs(uid(1),()=>db.query(
      "insert into public.crm_adoption_observations(organization_id,account_id,adoption_percent,source,evidence_note,created_by) values($1,$2,80,'customer_reported','Customer confirmed usage',$3)",
      [orgA,account,uid(1)]
    ));
    await actingAs(uid(1),()=>db.query(
      "insert into public.crm_customer_feedback(organization_id,account_id,nps_rating,source,evidence_note,created_by) values($1,$2,8,'csm_recorded','Customer shared rating',$3)",
      [orgA,account,uid(1)]
    ));
    const row=(await actingAs(uid(1),()=>db.query(
      "select adoption_percent,nps_rating from public.crm_account_evidence where account_id=$1",[account]
    ))).rows[0];
    assert.equal(row.adoption_percent,80);
    assert.equal(row.nps_rating,8);
  });
  await verified("tenant B and learner cannot view customer evidence",async()=>{
    assert.equal((await actingAs(uid(4),()=>db.query("select * from public.crm_account_evidence"))).rows.length,0);
    assert.equal((await actingAs(uid(3),()=>db.query("select * from public.crm_adoption_observations"))).rows.length,0);
  });
  await deniedWithSqlState("observations remain append-only even for CRM owners",()=>actingAs(uid(1),()=>db.query(
    "update public.crm_adoption_observations set adoption_percent=100 where account_id=$1",[account]
  )),"42501");
  await verified("onboarding summary counts all milestones",async()=>{
    const row=(await actingAs(uid(1),()=>db.query(
      "select milestone_count,completed_count from public.crm_onboarding_summary where account_id=$1",[account]
    ))).rows[0];
    assert.equal(row.milestone_count,1);
    assert.equal(row.completed_count,0);
  });
  await deniedWithSqlState("direct audit log writes are never authorized",()=>actingAs(uid(1),()=>db.query(
    "insert into public.crm_audit(organization_id,entity_type,entity_id,event_type) values($1,'fake',$2,'INSERT')",[orgA,lead]
  )),"42501");

  await verified("manager writes are allowed and created_by cannot be forged",async()=>{
    const newAccount=(await actingAs(uid(5),()=>db.query(
      "insert into public.crm_accounts(organization_id,name,created_by) values($1,'Gerencia de cuenta',$2) returning id,created_by",
      [orgA,uid(1)]
    ))).rows[0];
    assert.equal(newAccount.created_by,uid(5));
    const updated=(await actingAs(uid(5),()=>db.query(
      "update public.crm_accounts set lifecycle='customer' where organization_id=$1 and id=$2 returning lifecycle",
      [orgA,newAccount.id]
    ))).rows[0];
    assert.equal(updated.lifecycle,"customer");
    assert.equal((await actingAs(uid(2),()=>db.query(
      "select id from public.crm_accounts where organization_id=$1 and id=$2",
      [orgA,newAccount.id]
    ))).rows.length,1);
    const supervisorUpdate=await actingAs(uid(2),()=>db.query(
      "update public.crm_accounts set lifecycle='inactive' where organization_id=$1 and id=$2 returning id",
      [orgA,newAccount.id]
    ));
    // UPDATE USING(false) excludes target rows; PostgreSQL returns UPDATE 0.
    assert.equal(supervisorUpdate.rows.length,0);
    const stillActive=(await actingAs(uid(1),()=>db.query(
      "select lifecycle from public.crm_accounts where organization_id=$1 and id=$2",
      [orgA,newAccount.id]
    ))).rows[0];
    assert.equal(stillActive.lifecycle,"customer");
    assert.equal((await actingAs(uid(3),()=>db.query(
      "select id from public.crm_accounts where organization_id=$1 and id=$2",
      [orgA,newAccount.id]
    ))).rows.length,0);
    assert.equal((await actingAs(uid(4),()=>db.query(
      "select id from public.crm_accounts where organization_id=$1 and id=$2",
      [orgA,newAccount.id]
    ))).rows.length,0);
  });
  await verified("downgrading manager membership immediately revokes CRM mutation",async()=>{
    await db.query("update public.organization_memberships set role='supervisor' where organization_id=$1 and user_id=$2",[orgA,uid(5)]);
    try {
      await deniedWithSqlState("downgraded manager cannot insert CRM accounts",()=>actingAs(uid(5),()=>db.query(
        "insert into public.crm_accounts(organization_id,name,created_by) values($1,'No autorizado',$2)",
        [orgA,uid(5)]
      )),"42501");
    } finally {
      await db.query("update public.organization_memberships set role='manager' where organization_id=$1 and user_id=$2",[orgA,uid(5)]);
    }
  });
  await verified("inactive organization immediately loses CRM access",async()=>{
    await db.query("update public.organizations set active=false where id=$1",[orgA]);
    assert.equal((await actingAs(uid(1),()=>db.query("select id from public.crm_leads"))).rows.length,0);
    await db.query("update public.organizations set active=true where id=$1",[orgA]);
  });
  console.log(`CRM database checks: ${passed} passed`);
} catch (error) {
  console.error("CRM DATABASE CHECK FAILED:",error);
  process.exitCode=1;
} finally {
  await db.close();
}
