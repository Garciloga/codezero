import test from 'node:test';
import assert from 'node:assert/strict';
import {readdir,readFile} from 'node:fs/promises';
const root=new URL('../supabase/',import.meta.url);
test('Existing-QA Detroid upgrade is isolated from fresh-install migration sequence',async()=>{
 const names=await readdir(new URL('migrations/',root));
 assert.ok(names.includes('20261028045100_detroid_attempt_store.sql'));
 assert.ok(names.includes('20261028045101_detroid_academic_evidence.sql'));
 assert.equal(names.some(name=>name.includes('detroid_attempt_store_existing_qa_upgrade')),false);
 const upgrade=await readFile(new URL('qa/upgrade_drafts/20261028070000_detroid_attempt_store_existing_qa_upgrade.DRAFT.sql',root),'utf8');
 assert.match(upgrade,/DETROID_QA_UPGRADE_FUNCTION_DRIFT/);
 assert.match(upgrade,/DETROID_QA_UPGRADE_COLUMN_DRIFT/);
 assert.match(upgrade,/DETROID_QA_UPGRADE_PRIVILEGE_DRIFT/);
});
