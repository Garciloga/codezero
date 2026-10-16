import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// Read-only contracts for identity/workspace sources; this workstream NEVER edits them.
const workspace = readFileSync("supabase/sandbox/migrations/20261007055422_enterprise_workspace_sandbox.sql","utf8");
const profiles = readFileSync("supabase/migrations/001_initial.sql","utf8");
const core = readFileSync("supabase/migrations/20261016110000_crm_enterprise_core.sql","utf8");

const table = (source,name)=>{
  const start=source.indexOf("create table public."+name+" (");
  assert.ok(start>=0,"Expected shared table "+name+" not found");
  return source.slice(start,start+1400);
};

test("CRM authorization reads only declared organization and membership columns",()=>{
  const organization=table(workspace,"organizations");
  const membership=table(workspace,"organization_memberships");
  for (const name of ["id","active"]) assert.match(organization,new RegExp("\\b"+name+"\\s+"),"organizations."+name);
  for (const name of ["organization_id","user_id","active","role"])
    assert.match(membership,new RegExp("\\b"+name+"\\s+"),"organization_memberships."+name);
  for (const role of ["owner","admin","manager","supervisor"])
    assert.ok(membership.includes("'"+role+"'"),"Missing CRM role "+role);
  assert.match(core,/join\s+public\.organizations\s+o\s+on\s+o\.id\s*=\s*m\.organization_id\s+and\s+o\.active/i);
  assert.match(core,/m\.user_id\s*=\s*\(select\s+auth\.uid\(\)\)/i);
  assert.match(core,/m\.active/);
});

test("profile activity gate matches existing account-status enum",()=>{
  assert.match(profiles,/create\s+type\s+public\.account_status\s+as\s+enum\s*\([^)]*'active'/i);
  assert.match(table(profiles,"profiles"),/status\s+public\.account_status/);
  assert.match(core,/join\s+public\.profiles\s+p\s+on\s+p\.id\s*=\s*m\.user_id\s+and\s+p\.status\s*=\s*'active'/i);
});

test("CRM never tries to modify the identity/workspace tables",()=>{
  for (const tableName of ["profiles","organizations","organization_memberships","organization_access"]){
    assert.doesNotMatch(core,new RegExp("\\b(?:alter|create|drop|truncate|insert\\s+into|update|delete\\s+from)\\s+(?:table\\s+)?(?:public\\.|codezero_private\\.)?"+tableName+"\\b","i"));
  }
  assert.match(core,/create\s+schema\s+if\s+not\s+exists\s+crm_private/i);
});

test("disposable CRM integration fixture mirrors real profile statuses and mandatory email",()=>{
  const gate=readFileSync("scripts/crm-db-check.mjs","utf8");
  const enumSql=profiles.match(/create type public\.account_status as enum \([^)]*\)/i)?.[0];
  assert.ok(enumSql,"Missing canonical account_status enum");
  assert.ok(gate.includes(enumSql),"Disposable fixture must preserve the exact production enum labels");
  assert.match(gate,/email text not null/);
  assert.match(gate,/status public\.account_status not null default 'active'/);
  assert.match(gate,/update public\.profiles set status='suspended'/);
  assert.doesNotMatch(gate,/update public\.profiles set status='disabled'/);
  assert.match(gate,/manager writes are allowed and created_by cannot be forged/);
  assert.match(gate,/downgrading manager membership immediately revokes CRM mutation/);
});

test("ephemeral enterprise memberships reproduce mandatory display name and role constraints",()=>{
  const gate=readFileSync("scripts/crm-db-check.mjs","utf8");
  const sharedMembership=table(workspace,"organization_memberships");
  assert.match(sharedMembership,/display_name\s+text\s+not null\s+check\(length\(display_name\) between 1 and 120\)/);
  assert.match(sharedMembership,/role\s+text\s+not null\s+check\(role in \('owner','admin','manager','supervisor','learner'\)\)/);
  assert.match(gate,/display_name\s+text\s+not null\s+check\(length\(display_name\) between 1 and 120\)/);
  assert.match(gate,/role\s+text\s+not null\s+check\(role in \('owner','admin','manager','supervisor','learner'\)\)/);
  assert.match(gate,/insert into public\.organization_memberships\(organization_id,user_id,role,display_name\)/);
  assert.match(gate,/workspace fixture rejects undeclared roles/);
  assert.match(gate,/workspace fixture requires membership display_name/);
  assert.match(gate,/foreign key\(organization_id,reports_to\)/);
});
