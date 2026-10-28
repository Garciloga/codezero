import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';

const qaRoot=new URL('../supabase/qa/',import.meta.url);
const manifest=JSON.parse(await readFile(new URL('legacy_history/manifest.json',qaRoot),'utf8'));
const verification=await readFile(new URL('detroid_history_reconciliation_readonly.sql',qaRoot),'utf8');
const upgrade=await readFile(new URL('upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql',qaRoot),'utf8');
const canonical=s=>s.replace(/\r\n?/g,'\n');
const hash=s=>createHash('md5').update(s,'utf8').digest('hex');

test('three exact historical migrations are snapshotted separately from deployable migrations',async()=>{
 assert.equal(manifest.entries.length,3);
 assert.deepEqual(manifest.entries.map(e=>e.version),['20261026204828','20261026212756','20261026215000']);
 const filenames=await readdir(new URL('../migrations/',qaRoot));
 for(const entry of manifest.entries){
  assert.ok(/^202610\d{8}$/.test(entry.version));
  assert.ok(entry.file.endsWith('.history.sql'));
  assert.ok(!filenames.includes(entry.file));
  const file=canonical(await readFile(new URL('legacy_history/'+entry.file,qaRoot),'utf8'));
  assert.equal(hash(file),entry.md5,entry.name);
  assert.equal(Buffer.byteLength(file,'utf8'),entry.octets,entry.name);
 }
});

test('QA reconciliation is read-only and refuses names-only migration validation',()=>{
 assert.match(verification,/qa_reconciled_for_incremental_draft/);
 assert.match(verification,/QA_EXISTING_INCREMENTAL_DRAFT_ONLY/);
 assert.match(verification,/BLOCK_ALL_DB_WRITES_AND_INVESTIGATE/);
 assert.doesNotMatch(verification,/^\s*(?:INSERT|UPDATE|DELETE|ALTER|DROP|CREATE|TRUNCATE|REVOKE|GRANT|DO)\b/im);
 assert.match(upgrade,/DETROID_QA_UPGRADE_HISTORY_FINGERPRINT_DRIFT/);
 assert.match(upgrade,/md5\(array_to_string\(statements,chr\(10\)\)\)/);
 for(const e of manifest.entries){
  assert.ok(verification.includes(e.version)&&verification.includes(e.md5),e.name);
  assert.ok(upgrade.includes(e.version)&&upgrade.includes(e.md5),e.name);
 }
});
