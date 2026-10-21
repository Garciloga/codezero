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

/**
 * Lexical guard catches truncated SQL, unterminated strings, unmatched
 * parentheses and duplicate RLS sections before QA migrations are attempted.
 * It is not a substitute for actually executing SQL in PostgreSQL.
 */
function checkSqlStructure(source) {
  let inString=false, inComment=false, depth=0, statements=0;
  for(let index=0;index<source.length;index++) {
    const ch=source[index], next=source[index+1];
    if(inComment) {
      if(ch==="\n") inComment=false;
      continue;
    }
    if(!inString && ch==="-" && next==="-") {inComment=true;index++;continue;}
    if(ch==="'") {
      if(inString && next==="'") {index++;continue;}
      inString=!inString;
      continue;
    }
    if(inString) continue;
    if(ch==="(")depth++;
    else if(ch===")") {
      depth--;
      assert.ok(depth>=0, "closing parenthesis without opening parenthesis");
    } else if(ch===";" && depth===0)statements++;
  }
  assert.equal(inString,false,"unterminated SQL string literal");
  assert.equal(depth,0,"unbalanced SQL parentheses");
  return statements;
}
test("the complete PostgreSQL schema parses as a balanced single source",()=>{
  assert.ok(checkSqlStructure(sql)>=17,"unexpectedly few SQL statements");
  assert.equal((sql.match(/CREATE TABLE IF NOT EXISTS/g)??[]).length,4);
  assert.equal((sql.match(/ENABLE ROW LEVEL SECURITY/g)??[]).length,4);
  assert.equal((sql.match(/CREATE INDEX IF NOT EXISTS/g)??[]).length,6);
  for(const table of tables) {
    const pattern=new RegExp("ALTER TABLE garciloga_integrations\\."+table+
      " ENABLE ROW LEVEL SECURITY","g");
    assert.equal((sql.match(pattern)??[]).length,1,table+" RLS repeated or missing");
  }
  assert.match(sql,/CONSTRAINT gi_connector_secret_ref_format CHECK/);
  assert.match(sql,/secret_ref !~/);
});
test("SQL balance guard catches the previously truncated-connector regression",()=>{
  assert.throws(()=>checkSqlStructure(
    "CREATE TABLE broken (secret_ref text CHECK (secret_ref ~ '^[A-Z]+"
  ), /unterminated SQL string literal|unbalanced SQL parentheses/);
});

test("connector generation is monotonic and safely upgrades existing private QA tables",()=>{
  assert.match(sql,/generation bigint NOT NULL DEFAULT 0 CHECK \(generation >= 0\)/);
  assert.match(sql,/ALTER TABLE garciloga_integrations\.connector_installations\s+ADD COLUMN IF NOT EXISTS generation bigint NOT NULL DEFAULT 0/);
  assert.equal((sql.match(/ADD COLUMN IF NOT EXISTS generation/g)??[]).length,1);
});
