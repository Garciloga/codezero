import test from 'node:test';
import assert from 'node:assert/strict';
import {isTrustedFinanceBrowserRequest} from '../lib/security.ts';
const url='https://preview.example.test/api/internal/finance/entries';
const request=(origin,extra={})=>new Request(url,{headers:{...(origin?{origin}:{}),...extra}});
test('financial mutation accepts its actual request origin',()=>{
 assert.equal(isTrustedFinanceBrowserRequest(request('https://preview.example.test')),true);
});
test('forged forwarding headers cannot make attacker origin trusted',()=>{
 assert.equal(isTrustedFinanceBrowserRequest(request('https://attacker.example.test',{
  'x-forwarded-host':'attacker.example.test','x-forwarded-proto':'https'})),false);
 assert.equal(isTrustedFinanceBrowserRequest(request(null,{'x-forwarded-host':'preview.example.test'})),false);
});
test('malformed, null or unrelated origins are rejected',()=>{
 for(const origin of ['null','ftp://preview.example.test','https://other.example.test','https://preview.example.test/evil'])
  assert.equal(isTrustedFinanceBrowserRequest(request(origin)),false);
});
test('canonical application URL is allowed without trusting forwarded host',()=>{
 const old=process.env.NEXT_PUBLIC_APP_URL;
 process.env.NEXT_PUBLIC_APP_URL='https://canonical.example.test';
 try{assert.equal(isTrustedFinanceBrowserRequest(request('https://canonical.example.test')),true);}
 finally{if(old===undefined)delete process.env.NEXT_PUBLIC_APP_URL;else process.env.NEXT_PUBLIC_APP_URL=old;}
});
