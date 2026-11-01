import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {diagnose,sanitize,CATEGORIES} from '../lib/qa-master/diagnosis.mjs';
import {record,append,load,testState,moduleState} from '../lib/qa-master/ledger.mjs';

test('diagnosis separates infrastructure, test and application defects',()=>{
 assert.equal(diagnose({test:'t',output:"browserType.launch: Executable doesn't exist"}).defectOf,'infrastructure');
 assert.equal(diagnose({test:'t',output:'not ok 1 - x\nError [ERR_MODULE_NOT_FOUND]: Cannot find module'}).category,'TEST_DEFECT');
 const db=diagnose({test:'t',output:'not ok 11 - every migration-created public table is in the snapshot\nRLS policies mention'});
 assert.equal(db.category,'DATABASE','failing case name outranks incidental log words');
 const rls=diagnose({test:'t',output:'not ok 2 - outsider cannot read tickets\nerror: permission denied for table x 42501'});
 assert.equal(rls.category,'RLS_SECURITY');assert.equal(rls.autoFixAllowed,false,'security never auto-fixed');
 assert.equal(diagnose({test:'t',output:'not ok 1 - totals\nAssertionError expected 3 actual 2'}).category,'FUNCTIONAL');
 for(const c of ['FUNCTIONAL','RLS_SECURITY','TEST_DEFECT','INFRASTRUCTURE'])assert.ok(CATEGORIES.includes(c));
});
test('evidence is sanitized: tokens, keys, passwords and emails never persist',()=>{
 const s=sanitize('password=hunter2 sk_test_abc123 eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sig user@corp.com');
 for(const leak of ['hunter2','sk_test_abc123','eyJhbGci','user@corp.com'])assert.ok(!s.includes(leak),leak);
 assert.equal(record({result:'FAIL',sha:'abcdef1',error:'token: secret-value'}).error.includes('secret-value'),false);
});
test('ledger state machine: REGRESSION, BLOCKED and CERTIFIED need real evidence',()=>{
 const f=join(mkdtempSync(join(tmpdir(),'nara-ledger-')),'l.jsonl');
 const r=(o)=>append(f,record({module:'m',test:'t1',testType:'unit',sha:'aaaaaaa',...o}));
 assert.equal(testState([]),'NOT_COVERED');
 r({result:'PASS'});r({result:'FAIL',sha:'bbbbbbb'});
 assert.equal(testState(load(f)),'REGRESSION');
 assert.equal(moduleState(load(f),{module:'m',sha:'bbbbbbb',requirements:['unit']}).state,'REGRESSION');
 r({result:'PASS',sha:'ccccccc'});
 const pass=moduleState(load(f),{module:'m',sha:'ccccccc',requirements:['unit','e2e']});
 assert.equal(pass.state,'NOT_COVERED');assert.deepEqual(pass.missing,['e2e']);
 r({result:'PASS',sha:'ccccccc',testType:'e2e',test:'t2'});
 assert.equal(moduleState(load(f),{module:'m',sha:'ccccccc',requirements:['unit','e2e']}).state,'PASS','not CERTIFIED without review');
 r({result:'PASS',sha:'ccccccc',testType:'human-review',test:'review',reviewedBy:'owner'});
 assert.equal(moduleState(load(f),{module:'m',sha:'ccccccc',requirements:['unit','e2e']}).state,'CERTIFIED');
 assert.throws(()=>record({result:'CERTIFIED',sha:'ccccccc'}),/LEDGER_INVALID_RESULT/,'nobody can write CERTIFIED directly');
});
