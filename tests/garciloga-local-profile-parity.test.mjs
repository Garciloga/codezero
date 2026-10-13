import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {classifyColumns,EXPECTED_COLUMNS} from '../scripts/garciloga-local-profile-parity.mjs';

const sql=readFileSync(new URL('../supabase/local_qa_drafts/060_profile_parity_additive.sql',import.meta.url),'utf8');
const fields=Object.entries(EXPECTED_COLUMNS);

test('exactly four missing schema fields can be detected without user values',()=>{
 assert.equal(classifyColumns(JSON.stringify(fields.map(([name])=>[name,null]))),'LOCAL_PROFILE_PARITY_MISSING_4');
 assert.equal(classifyColumns(JSON.stringify(fields)),'LOCAL_PROFILE_PARITY_ALREADY_PRESENT');
 assert.throws(()=>classifyColumns(JSON.stringify(fields.slice(0,3))),/INVALID_LOCAL_PROFILE_CATALOG/);
 assert.throws(()=>classifyColumns(JSON.stringify(fields.map(([name,type])=>[name,name==='avatar_version'?'text':type]))),/SCHEMA_DRIFT/);
 assert.throws(()=>classifyColumns(JSON.stringify(fields.map(([name,type])=>[name,name==='avatar_version'?null:type]))),/SCHEMA_DRIFT/);
});

test('SQL preserves all records with atomic, additive changes and no billing writes',()=>{
 assert.match(sql,/(?:^|\n)BEGIN;\s*SET LOCAL garciloga\.profile_parity_guard/);
 assert.equal((sql.match(/\bALTER TABLE public\.profiles\b/g)||[]).length,1);
 for(const [name,type] of fields)assert.match(sql,new RegExp('ADD COLUMN '+name+' '+type));
 assert.match(sql,/stripe_cancel_at_period_end boolean NOT NULL DEFAULT false/);
 assert.match(sql,/LOCAL_PROFILE_PARITY_PREFLIGHT_FAILED/);
 assert.match(sql,/LOCAL_PROFILE_PARITY_POSTFLIGHT_FAILED/);
 assert.match(sql,/NOTIFY pgrst, 'reload schema';/);
 assert.match(sql,/COMMIT;\s*$/);
 assert.doesNotMatch(sql,/\b(DROP|TRUNCATE|DELETE FROM|UPDATE public\.profiles|INSERT INTO|ALTER ROLE|CREATE POLICY|DISABLE ROW LEVEL SECURITY)\b/i);
});

test('sensitive newly-added columns still deny all authenticated direct UPDATE',()=>{
 for(const [name] of fields)assert.match(sql,new RegExp("has_column_privilege\\('authenticated','public\\.profiles','"+name+"','UPDATE'\\)"));
 assert.match(sql,/has_table_privilege\('anon','public.profiles','SELECT'\)/);
 assert.match(sql,/relrowsecurity/);
 assert.match(sql,/has_column_privilege\('authenticated','public.profiles','full_name','UPDATE'\)/);
});

test('without explicit flag no Docker/DB inspection or mutation occurs',()=>{
 const script=fileURLToPath(new URL('../scripts/garciloga-local-profile-parity.mjs',import.meta.url));
 const p=spawnSync(process.execPath,[script],{encoding:'utf8',timeout:8000});
 assert.equal(p.status,2);
 const summary=JSON.parse(p.stdout);
 assert.equal(summary.code,'EXPLICIT_LOCAL_FLAG_REQUIRED');
 assert.equal(summary.local_schema_modified,false);
 assert.equal(summary.e2e_certified,false);
 assert.equal(summary.production_approved,false);
});
