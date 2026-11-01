import test from 'node:test';
import assert from 'node:assert/strict';
import {checkIntegrity} from '../scripts/qa-master-integrity.mjs';
const lock={packages:{'':{},'node_modules/@playwright/test':{version:'1.62.1',integrity:'sha512-x'}}};
const st=(r,id)=>r.find(c=>c.id.startsWith(id)).status;
test('integrity gate fails on drift, mutable actions or tag-only images and never passes a missing image',()=>{
 const ok=checkIntegrity({lock,dockerfile:'@playwright/test@1.62.1',workflows:{a:'uses: actions/x@'+'a'.repeat(40)},image:'r/i@sha256:'+'b'.repeat(64)});
 assert.ok(ok.every(c=>c.status==='PASS'));
 const bad=checkIntegrity({lock,dockerfile:'@playwright/test@1.60.0',workflows:{a:'uses: actions/x@v4'},image:'r/i:latest'});
 assert.equal(st(bad,'playwright'),'FAIL');assert.equal(st(bad,'pinned'),'FAIL');assert.equal(st(bad,'runner'),'FAIL');
 assert.equal(st(checkIntegrity({lock,dockerfile:'',workflows:{},image:undefined}),'runner'),'BLOCKED');
});
