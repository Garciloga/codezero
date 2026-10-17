import test from 'node:test';
import assert from 'node:assert/strict';
import {isSameOriginMutation, revokeAllSessions} from '../lib/identity-access/session-security.mjs';
const req=(url,origin,extra={})=>({url,headers:new Headers({...extra,...(origin===null?{}:{origin})})});
test('strict same-origin HTTPS is allowed even with a non-default port',()=>{
  for(const origin of ['https://example.com','https://example.com:8443','https://a.example.test'])
    assert.equal(isSameOriginMutation(req(origin+'/api/identity-access/sessions',origin)),true);
});
test('literal local IPv4 IPv6 and localhost HTTP work in isolated development',()=>{
  for(const origin of ['http://localhost:3000','http://127.0.0.1:5456','http://[::1]:3001'])
    assert.equal(isSameOriginMutation(req(origin+'/api/identity-access/sessions',origin)),true);
});
test('public HTTP and lookalike loopback domains never authorize credentialed writes',()=>{
  for(const origin of ['http://example.com','http://localhost.evil.test','http://127.0.0.1.evil.test','http://[::2]:3000','http://10.1.0.1','http://192.168.1.2'])
    assert.equal(isSameOriginMutation(req(origin+'/api/identity-access/sessions',origin)),false,origin);
});
test('missing, foreign, changed scheme, wrong port and invalid Origin always deny',()=>{
  for(const origin of [null,'https://evil.test','https://example.com:444','http://example.com','not a URL','https://example.com/extra'])
    assert.equal(isSameOriginMutation(req('https://example.com/api/identity-access/sessions',origin)),false,String(origin));
});
test('forwarded-host and forwarded-proto cannot override mismatched or absent Origin',()=>{
  const forwarded={'x-forwarded-host':'example.com','x-forwarded-proto':'https'};
  assert.equal(isSameOriginMutation(req('https://example.com/api/identity-access/sessions','https://evil.test',forwarded)),false);
  assert.equal(isSameOriginMutation(req('https://example.com/api/identity-access/sessions',null,forwarded)),false);
});
test('invalid Request URLs fail closed and are not interpreted as origin',()=>{
  for(const url of ['relative/path','not-a-url','ftp://example.com/api'])
    assert.equal(isSameOriginMutation(req(url,'https://example.com')),false,url);
});
test('global session revocation still uses global scope only after getUser succeeds',async()=>{
  let scope=null;
  const client={auth:{getUser:async()=>({data:{user:{id:'synthetic'}},error:null}),signOut:async opts=>{scope=opts.scope;return {error:null}}}};
  assert.equal(await revokeAllSessions(client),204);
  assert.equal(scope,'global');
  scope=null;
  assert.equal(await revokeAllSessions({auth:{getUser:async()=>({data:null,error:null}),signOut:async()=>{scope='bad'}}}),401);
  assert.equal(scope,null);
});
