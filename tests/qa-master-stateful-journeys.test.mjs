import test from 'node:test';
import assert from 'node:assert/strict';
import {assertQAWrite,runStatefulJourneys} from '../lib/qa-master/stateful-journeys.mjs';
const hostname='codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app';
const target={hostname,origin:'https://'+hostname};
test('stateful network scope rejects production, off-origin, provider, cron and query injection',()=>{
 assert.equal(assertQAWrite(target,'/api/teams/one-on-ones'),target.origin+'/api/teams/one-on-ones');
 for(const path of ['https://garciloga.com/api/teams/one-on-ones','/api/cron/growth-campaigns','/api/checkout','/api/teams/one-on-ones?organization_id=other','/api/locale#other','//api.stripe.com/v1/charges'])assert.throws(()=>assertQAWrite(target,path));
 assert.throws(()=>assertQAWrite({hostname:'codezero.vercel.app',origin:'https://codezero.vercel.app'},'/api/locale'));
 const immutable={hostname:'codezero-4o948e8kb-codezerov1.vercel.app',origin:'https://codezero-4o948e8kb-codezerov1.vercel.app'};
 assert.equal(assertQAWrite(immutable,'/api/locale'),immutable.origin+'/api/locale');
});
test('stateful runner rejects unverified fixtures before any database or browser operation',async()=>{
 let calls=0;const operation=()=>{calls++;throw Error('must not call');};
 await assert.rejects(runStatefulJourneys({admin:{from:operation},fixture:{projectRef:'kwfzhpapvpdatdfwhouf',roles:[]},person:operation,target,visit:operation}));
 assert.equal(calls,0);
});
