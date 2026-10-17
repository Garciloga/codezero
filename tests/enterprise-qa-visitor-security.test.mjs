import test from 'node:test';
import assert from 'node:assert/strict';
import {VISITOR_NEGATIVE_CASES,assertVisitorSecurityCase} from '../scripts/enterprise-qa-visitor-security-e2e.mjs';

test('visitor negative E2E inventory contains only approved nonmutating denials',()=>{
 assert.equal(VISITOR_NEGATIVE_CASES.length,5);
 assert.deepEqual(VISITOR_NEGATIVE_CASES.map(x=>x.expected),[401,403,403,403,503]);
 assert.ok(VISITOR_NEGATIVE_CASES.every(x=>x.path.startsWith('/api/')));
 assert.ok(VISITOR_NEGATIVE_CASES.every(x=>assertVisitorSecurityCase(x)===x));
 assert.deepEqual(VISITOR_NEGATIVE_CASES.filter(x=>x.method==='POST').map(x=>x.path),
 ['/api/teams/accept','/api/stripe/checkout','/api/support/tickets','/api/stripe/webhook']);
});
test('unapproved endpoints, cloned cases and financial mutations fail closed',()=>{
 for(const item of [
  {name:'danger',path:'/api/stripe/checkout',method:'POST',expected:200,data:'{}'},
  {name:'write',path:'/api/admin',method:'POST',expected:403,data:'{}'},
  {...VISITOR_NEGATIVE_CASES[2]},
 ])assert.throws(()=>assertVisitorSecurityCase(item),/QA_SECURITY_CASE_NOT_APPROVED/);
});
