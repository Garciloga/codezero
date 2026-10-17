import test from 'node:test';
import assert from 'node:assert/strict';
import {assertQaPublicEnv,probeQaAuthAnonymous} from '../scripts/enterprise-qa-auth-probes.mjs';
const env={
  NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_ueV-MilksWdQNvoU7SY4aQ_ncIEKyYT',
  VERCEL_ENV:'preview',
};
const fakeFetch=(overrides={})=>async(url,opts)=>{
 assert.ok(url.startsWith(env.NEXT_PUBLIC_SUPABASE_URL+'/'));
 assert.equal(opts.headers.apikey,env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
 if(url.includes('/rpc/'))assert.equal(opts.method,'POST');
 const key=url.split('?')[0].replace(env.NEXT_PUBLIC_SUPABASE_URL,'');
 const obj=overrides[key]||(
  key==='/auth/v1/health'?{status:200,body:{version:'qa'}}:
  key==='/rest/v1/levels'?{status:401,body:{code:'42501'}}:
  {status:401,body:{code:'42501'}}
 );
 return {status:obj.status,json:async()=>obj.body};
};
test('public QA probes bind to exact project and reject production',()=>{
 assert.doesNotThrow(()=>assertQaPublicEnv(env));
 for(const changes of [{VERCEL_ENV:'production'},{NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'},
   {NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'fake'}])
   assert.throws(()=>assertQaPublicEnv({...env,...changes}),/QA_PUBLIC_AUTH_/);
});
test('anonymous Supabase Auth and privileged RPC probes pass only on explicit denial',async()=>{
 const checks=await probeQaAuthAnonymous(env,fakeFetch());
 assert.equal(checks.length,4);
 assert.deepEqual(checks.slice(0,3).map(x=>x.ok),[true,true,true]);
 assert.equal(checks[3].diagnostic,true);
 assert.equal(checks[3].ok,null);
});
test('public QA tests detect missing grants and accidental RPC exposure',async()=>{
 const checks=await probeQaAuthAnonymous(env,fakeFetch({
 '/rest/v1/rpc/accept_company_invitation':{status:200,body:{id:'unexpected'}},
 '/rest/v1/profiles':{status:200,body:[]},
 '/auth/v1/health':{status:503,body:{}},
 }));
 assert.deepEqual(checks.slice(0,3).map(x=>x.ok),[false,false,false]);
});
