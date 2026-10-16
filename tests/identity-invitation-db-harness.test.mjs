import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
const path = new URL('../scripts/identity-invitation-db-check.mjs',import.meta.url);
const src = readFileSync(path,'utf8');
const declaration = readFileSync(new URL('../docs/identity-access/sql/20261016_revoke_company_invitation_atomic.DRAFT.sql',import.meta.url),'utf8');

test('DB harness has valid ESM syntax without needing PGlite at parse time',()=>{
  assert.doesNotThrow(()=>execFileSync(process.execPath,['--check',path.pathname],{timeout:10000}));
});
test('DB harness uses a fresh in-memory PostgreSQL and never contacts QA or production',()=>{
  assert.match(src,/new PGlite\(\)/);
  assert.doesNotMatch(src,/new PGlite\(\s*['"\x60]/);
  assert.doesNotMatch(src,/fetch\(|https?:\/\/|postgres(?:ql)?:\/\/|process\.env/);
  assert.match(src,/finally\s*\{\s*await db\.close\(\)/);
});
test('DB harness executes same draft rather than a second reimplementation',()=>{
  assert.match(src,/readFileSync\(new URL\('\.\.\/docs\/identity-access\/sql\/20261016_revoke_company_invitation_atomic\.DRAFT\.sql'/);
  assert.match(src,/await db\.exec\(draft\)/);
  assert.match(declaration,/CREATE OR REPLACE FUNCTION public\.revoke_company_invitation/);
});
test('DB harness seeds two organizations with scoped owners',()=>{
  assert.match(src,/const A = id\(100\), B = id\(101\)/);
  assert.match(src,/\[A,ownerA,B,ownerB,learnerA,delegateA\]/);
  assert.match(src,/company_can_invite\(p_org uuid,p_actor uuid,p_team uuid\)/);
});
test('DB harness asserts preserved execute privileges and atomic rollback on audit error',()=>{
  for(const part of ["has_function_privilege('authenticated'", "has_function_privilege('service_role'", 'assert.deepEqual(result.rows,[{auth:false,service:true,definer:false}])',
    'FAKE_AUDIT_FAILURE', 'assert.equal((await revokedState(invite.rollback)).revoked_at,null)',
    'assert.equal(await auditCount(invite.rollback),0)'])assert.ok(src.includes(part),part);
});
test('DB harness covers rejection of duplicate, invalid and foreign requests',()=>{
  for(const part of ['repeating revocation fails','cross-tenant and unauthorized actors','accepted, expired and already-revoked','delegated team invitation',
    'other organization owner']) assert.ok(src.includes(part),part);
});
test('DB harness explicitly limits concurrent proof to external multi-session PostgreSQL',()=>{
  assert.match(src,/concurrent-client ordering still requires a real two-session PostgreSQL test/);
  assert.doesNotMatch(src,/Promise\.all\(/);
});
