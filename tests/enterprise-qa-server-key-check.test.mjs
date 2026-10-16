import test from 'node:test';
import assert from 'node:assert/strict';
import {assertQaServerProbeEnvironment,verifyQaServerKey} from '../scripts/enterprise-qa-server-key-check.mjs';

const QA={
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_APP_URL:'https://codezero-git-qa-enterprise-integrated-20261016-codezerov1.vercel.app',
  CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',
  CODEZERO_ENVIRONMENT:'sandbox',
  CODEZERO_WORKSPACE_SANDBOX:'1',
  VERCEL_ENV:'preview',
  SUPABASE_SECRET_KEY:'sb_'+'secret_'+'qa_mock_token_NOT_REAL_123456789abcdef',
};
const mock=status=>async(url,request)=>{
  assert.equal(url,'https://lfbviwinvgcydgcpfezp.supabase.co/rest/v1/levels?select=id');
  assert.equal(request.method,'HEAD');
  assert.equal(request.redirect,'manual');
  assert.equal(request.headers.apikey,QA.SUPABASE_SECRET_KEY);
  assert.equal(request.headers.Authorization,'Bearer '+QA.SUPABASE_SECRET_KEY);
  return {status,headers:{get:key=>key==='sb-error-code'&&status===401?'UNAUTHORIZED_INVALID_API_KEY':null}};
};
test('QA server key diagnostic refuses production and other projects',()=>{
  assert.doesNotThrow(()=>assertQaServerProbeEnvironment(QA));
  for(const change of [
    {VERCEL_ENV:'production'},
    {NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},
    {CODEZERO_SANDBOX_PROJECT_REF:'kwfzhpapvpdatdfwhouf'},
    {CODEZERO_ENVIRONMENT:'production'},
    {CODEZERO_WORKSPACE_SANDBOX:'0'},
    {NEXT_PUBLIC_APP_URL:'https://codezero-nine.vercel.app'},
  ]) assert.throws(()=>assertQaServerProbeEnvironment({...QA,...change}),
    /QA_SERVER_PROBE_WRONG_/);
});
test('QA server HEAD accepted only on successful gateway status',async()=>{
  assert.deepEqual(await verifyQaServerKey(QA,mock(200)),
    {ok:true,http:200,category:'qa_server_key_accepted'});
  assert.deepEqual(await verifyQaServerKey(QA,mock(401)),
    {ok:false,http:401,category:'qa_server_key_rejected_by_gateway'});
});
test('diagnostic refuses missing keys and never attempts request',async()=>{
  const fail=()=>{throw Error('must not call remote gateway')};
  assert.deepEqual(await verifyQaServerKey({...QA,SUPABASE_SECRET_KEY:''},fail),
    {ok:false,category:'qa_server_key_missing_or_malformed'});
  assert.deepEqual(await verifyQaServerKey({...QA,SUPABASE_SECRET_KEY:' '+'sb_'+'secret_'+'fake '},fail),
    {ok:false,category:'qa_server_key_missing_or_malformed'});
});
test('diagnostics never include secrets even on network or role errors',async()=>{
  const denied=await verifyQaServerKey(QA,mock(403));
  const network=await verifyQaServerKey(QA,async()=>{throw Error('Authorization: Bearer '+QA.SUPABASE_SECRET_KEY)});
  assert.equal(denied.category,'qa_privileged_access_denied');
  assert.equal(network.category,'qa_data_api_network_error');
  assert.ok(!JSON.stringify([denied,network]).includes(QA.SUPABASE_SECRET_KEY));
});
