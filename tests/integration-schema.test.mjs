import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const sql=readFileSync(new URL("../lib/integration-engine/schema.sql",import.meta.url),"utf8");
const tables=["workflows","events","runs","connector_installations"];

test("all integration tables live in private namespace with explicit RLS",()=>{
  assert.match(sql,/CREATE SCHEMA IF NOT EXISTS garciloga_integrations/);
  assert.match(sql,/REVOKE ALL ON SCHEMA garciloga_integrations FROM PUBLIC/);
  for(const table of tables){
    assert.match(sql,new RegExp("CREATE TABLE IF NOT EXISTS garciloga_integrations\\."+table+"\\s*\\("));
    assert.match(sql,new RegExp("ALTER TABLE garciloga_integrations\\."+table+" ENABLE ROW LEVEL SECURITY"));
    assert.match(sql,new RegExp("PRIMARY KEY \\(tenant_id, "+(table==="connector_installations"?"connector_id":"id")+"\\)"));
  }
  assert.match(sql,/REVOKE ALL ON ALL TABLES IN SCHEMA garciloga_integrations FROM PUBLIC/);
});

test("schema never grants public access or stores credential values",()=>{
  assert.doesNotMatch(sql,/GRANT\s+.+\s+TO\s+(?:PUBLIC|anon|authenticated)/i);
  assert.doesNotMatch(sql,/SECURITY DEFINER/i);
  assert.match(sql,/secret_ref text/);
  assert.doesNotMatch(sql,/\baccess_token\s+text|\brefresh_token\s+text|\bpassword\s+text/i);
});

test("run key and tenant indexes support durable retry queue",()=>{
  assert.match(sql,/CREATE INDEX IF NOT EXISTS gi_runs_due/);
  assert.match(sql,/CREATE INDEX IF NOT EXISTS gi_runs_expired/);
  assert.match(sql,/CHECK \(status IN \('queued', 'running', 'succeeded', 'dead'\)\)/);
  assert.match(sql,/FOREIGN KEY \(tenant_id, workflow_id\)/);
  assert.match(sql,/FOREIGN KEY \(tenant_id, event_id\)/);
});
