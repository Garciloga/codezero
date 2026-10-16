import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = "supabase/migrations/";
const migrations = [
  "20261016110000_crm_enterprise_core.sql",
  "20261016120000_crm_success_renewals_reports.sql",
  "20261016130000_crm_leads_onboarding.sql",
  "20261016140000_crm_audit_transitions.sql",
  "20261016150000_crm_customer_evidence.sql",
  "20261016160000_crm_playbook_tasks.sql",
];

function load(name) { return readFileSync(ROOT + name,"utf8"); }

/**
 * Lightweight syntax integrity check only: PostgreSQL execution is the
 * definitive validator. This checks delimiter pairing, not full SQL grammar.
 */
function dollarQuoteProblems(sql) {
  let open = null;
  const errors = [];
  for (const [i,line] of sql.split("\n").entries()) {
    if (/\bas\s+\$(?![\w$])|^\s*\$\s*;/.test(line)) {
      errors.push("malformed dollar quote near line " + (i + 1));
    }
    for (const match of line.matchAll(/\$[A-Za-z_0-9]*\$/g)) {
      const token = match[0];
      if (open === null) open = token;
      else if (token === open) open = null;
      else errors.push("mismatched delimiter " + token + " at line " + (i + 1));
    }
  }
  if (open !== null) errors.push("unclosed SQL function quote " + open);
  return errors;
}

test("each isolated CRM migration is transaction-scoped and has balanced SQL dollar quotes",()=>{
  for (const migration of migrations) {
    const sql = load(migration);
    assert.match(sql,/^\s*--[^\n]*\n[\s\S]*?\bbegin\s*;/i,migration);
    assert.match(sql,/\bcommit\s*;\s*$/i,migration);
    assert.deepEqual(dollarQuoteProblems(sql),[],migration);
  }
});

test("all CRM table changes stay inside CRM-owned names",()=>{
  for (const migration of migrations) {
    const sql = load(migration);
    const matches = [...sql.matchAll(/\b(?:alter|create)\s+table\s+(?:if\s+not\s+exists\s+)?public\.([a-z_0-9]+)/gi)];
    for (const [,table] of matches) {
      assert.ok(table.startsWith("crm_"),migration + ": unexpected table "+table);
    }
  }
});

test("lead conversion and playbooks only expose invoker SQL wrappers",()=>{
  const lead = load(migrations[2]);
  const playbook = load(migrations[5]);
  assert.match(lead,/create\s+function\s+crm_private\.crm_convert_lead_impl\([\s\S]*?security\s+definer/i);
  assert.match(lead,/create\s+function\s+public\.crm_convert_lead\([\s\S]*?security\s+invoker/i);
  assert.match(playbook,/create\s+function\s+crm_private\.generate_playbook_tasks_impl\([\s\S]*?security\s+definer/i);
  assert.match(playbook,/create\s+function\s+public\.crm_generate_playbook_tasks\([\s\S]*?security\s+invoker/i);
  assert.doesNotMatch(lead,/create\s+function\s+public\.crm_convert_lead\([^]*?security\s+definer/i);
  assert.match(lead,/grant\s+insert\(organization_id,company_name,contact_name,email,source,notes,created_by\)/i);
  assert.doesNotMatch(lead,/grant\s+insert\([^)]*\bconverted_at\b[^)]*\)\s+on\s+public\.crm_leads/i);
  assert.match(playbook,/unique\s*\(organization_id,automation_key\)/i);
});

test("CRM public views use invoker RLS and customer evidence is append-only",()=>{
  const views = [load(migrations[1]),load(migrations[4])];
  for (const sql of views) {
    for (const def of sql.matchAll(/create\s+view\s+public\.(crm_\w+)\s+with\s*\(([^)]*)\)/gi)) {
      assert.match(def[2],/security_invoker\s*=\s*true/i,def[1]);
    }
  }
  const evidence = load(migrations[4]);
  assert.match(evidence,/crm_adoption_observations/);
  assert.match(evidence,/crm_customer_feedback/);
  assert.doesNotMatch(evidence,/grant\s+update\s+on\s+public\.crm_(?:adoption_observations|customer_feedback)/i);
});

test("CRM tables declare tenant access checks and no anonymous writes",()=>{
  const core=load(migrations[0]);
  assert.match(core,/crm_private\.crm_access\(organization_id,false\)/);
  assert.match(core,/crm_private\.crm_access\(organization_id,true\)/);
  for(const migration of migrations){
    assert.doesNotMatch(load(migration),/grant\s+(?:all|insert|update|delete)\s+on\s+(?:table\s+)?public\.crm_\w+\s+to\s+(?:public|anon)\b/i);
  }
});

test("SQL delimiter guard catches both malformed wrapper syntax and unclosed functions",()=>{
  const invalidSingle = [
    "create function public.crm_convert_lead() returns integer language sql as $",
    "select 1;", "$;"
  ].join(String.fromCharCode(10));
  const unclosed = "create function crm_private.sample() returns integer language sql as "
    + String.fromCharCode(36).repeat(2) + String.fromCharCode(10) + "select 1;";
  assert.ok(dollarQuoteProblems(invalidSingle).length > 0);
  assert.ok(dollarQuoteProblems(unclosed).length > 0);
});

test("CRM financial aggregates cross the API boundary as exact decimal strings",()=>{
  const report=load(migrations[1]);
  assert.match(report,/count\(\*\)::text\s+as\s+opportunity_count/i);
  assert.match(report,/coalesce\(sum\(amount_cents\),0\)::text\s+as\s+amount_cents/i);
  assert.doesNotMatch(report,/sum\(amount_cents\)::numeric\s+as\s+amount_cents/i);
});

test("CRM-only unit-test runner declares Node type-stripping explicitly",()=>{
  const source=readFileSync("scripts/crm-test.mjs","utf8");
  assert.match(source,/--experimental-strip-types/);
  assert.match(source,/tests\/crm-health\.test\.mjs/);
  assert.match(source,/tests\/crm-forecast\.test\.mjs/);
  assert.match(source,/tests\/crm-migrations-contract\.test\.mjs/);
});

test("direct CRM RLS authorization enforces current email confirmation",()=>{
  const sql=load(migrations[0]);
  assert.match(sql,/from\s+auth\.users\s+u/i);
  assert.match(sql,/u\.id\s*=\s*\(select\s+auth\.uid\(\)\)/i);
  assert.match(sql,/u\.email_confirmed_at\s+is\s+not\s+null/i);
  assert.match(sql,/crm_private\.crm_access\(organization_id,false\)/i);
  assert.match(sql,/crm_private\.crm_access\(organization_id,true\)/i);
});
