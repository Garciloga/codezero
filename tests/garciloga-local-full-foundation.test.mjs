import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {buildFullFoundationSql} from '../scripts/garciloga-local-full-foundation.mjs';
import {LOCAL_DB_REQUIREMENTS} from '../scripts/garciloga-local-db-readiness.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
const modules=['010_account_foundation.sql','020_academy_foundation.sql',
 '030_rate_limit_foundation.sql','040_support_foundation.sql','050_organization_foundation.sql'];
const sql=buildFullFoundationSql(modules.map(f=>readFileSync(root+'/supabase/local_qa_drafts/'+f,'utf8')));

test('15 gates are reconstructed in one transaction with fail-closed postflight',()=>{
  assert.equal(LOCAL_DB_REQUIREMENTS.length,14);
  assert.match(sql,/^BEGIN;\nSET LOCAL garciloga\.local_qa_explicit/);
  assert.match(sql,/LOCAL_CONVERSION_TABLE_RLS_MISSING/);
  assert.match(sql,/LOCAL_CONVERSION_UNSAFE_GRANTS/);
  assert.match(sql,/LOCAL_ACCOUNT_POSTFLIGHT_SECURITY_GATE_FAILED/);
  assert.match(sql,/COMMIT;\n$/);
  assert.equal((sql.match(/^COMMIT;$/gm)??[]).length,1);
  assert.equal((sql.match(/^BEGIN;$/gm)??[]).length,1);
});

test('no unsupported auto migration and all 14 table targets are declared',()=>{
  for(const [,schema,table] of LOCAL_DB_REQUIREMENTS){
    assert.ok(sql.toLowerCase().includes('create table '+schema+'.'+table) ||
      sql.toLowerCase().includes('create table if not exists '+schema+'.'+table),
      schema+'.'+table);
  }
  assert.match(sql,/CREATE TRIGGER on_auth_user_created/);
  assert.doesNotMatch(sql,/\b(?:supabase link|supabase db push|stripe checkout|drop schema|truncate table)\b/i);
});

test('academy, rate and support deny direct writes, organization access is viewer-scoped',()=>{
  assert.match(sql,/REVOKE ALL ON public\.courses,/);
  assert.match(sql,/REVOKE INSERT,UPDATE,DELETE ON public\.support_tickets,public\.support_ticket_messages/);
  assert.match(sql,/REVOKE ALL ON public\.api_rate_limits FROM PUBLIC/);
  assert.match(sql,/CREATE POLICY organization_access_own_viewer/);
  assert.match(sql,/viewer_id=\(SELECT auth\.uid\(\)\)/);
  assert.match(sql,/status='published' AND level_number=1/);
});

test('CLI requires explicit local flags',()=>{
  const p=fileURLToPath(new URL('../scripts/garciloga-local-full-foundation.mjs',import.meta.url));
  assert.throws(()=>execFileSync(process.execPath,[p],{encoding:'utf8'}),err=>
    err.status===2&&err.stdout.includes('EXPLICIT_LOCAL_FLAG_REQUIRED'));
  assert.throws(()=>buildFullFoundationSql([]),/MISSING_LOCAL_SQL_MODULE/);
});

test('only local Supabase Studio snippets are ignored; audited schema stays versioned',()=>{
  const ignore=readFileSync(root+'/.gitignore','utf8');
  const rules=ignore.split(/\r?\n/).map(x=>x.trim()).filter(x=>x&&!x.startsWith('#'));
  assert.equal(rules.filter(x=>x==='/supabase/snippets/').length,1);
  assert.ok(!rules.some(x=>x.includes('supabase/migrations') ||
    x.includes('supabase/local_qa_drafts') || x==='/supabase/'));
});
