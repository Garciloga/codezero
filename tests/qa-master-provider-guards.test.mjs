import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHmac} from 'node:crypto';
import vm from 'node:vm';
import ts from 'typescript';
const src=readFileSync(new URL('../lib/qa-master/provider-integrations.ts',import.meta.url),'utf8');
const output=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const exports={};const env={SUPABASE_SECRET_KEY:'test-only-signing-secret'};
vm.runInNewContext(output,{exports,process:{env},Buffer,require:name=>name==='node:crypto'?{createHmac,timingSafeEqual:(a,b)=>a.equals(b)}:{} });
const qa={VERCEL_ENV:'preview',VERCEL_GIT_COMMIT_REF:'feat/nara-qa-master-modular-certification-20261031',CODEZERO_ENVIRONMENT:'sandbox',CODEZERO_SANDBOX_PROJECT_REF:'lfbviwinvgcydgcpfezp',NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co',GARCILOGA_QA_MASTER_ATTEST:'1',CODEZERO_QA_PROVIDER_TESTS:'1',STRIPE_SECRET_KEY:'sk_test_fixture',GARCILOGA_QA_FIXTURE_AGENT_KEY:'x'.repeat(48)};
test('provider probe rejects production, foreign database, live payment key and disabled switch',()=>{
 assert.equal(exports.providerContextAllowed(qa),true);
 for(const [key,value] of [['VERCEL_ENV','production'],['CODEZERO_SANDBOX_PROJECT_REF','foreign'],['STRIPE_SECRET_KEY','sk_live_fixture'],['CODEZERO_QA_PROVIDER_TESTS','0']])assert.ok(!exports.providerContextAllowed({...qa,[key]:value}));
});
test('provider request rejects tampering, stale and future signatures',()=>{
 const body={action:'prepare'},timestamp='1793538000',now=Number(timestamp)*1000;
 const signature=createHmac('sha256',env.SUPABASE_SECRET_KEY).update(timestamp+'.'+JSON.stringify(body)).digest('hex');
 assert.equal(exports.verifyProviderRequest(body,timestamp,signature,now),true);
 assert.equal(exports.verifyProviderRequest({action:'cleanup'},timestamp,signature,now),false);
 assert.equal(exports.verifyProviderRequest(body,timestamp,signature,now+301000),false);
 assert.equal(exports.verifyProviderRequest(body,timestamp,signature,now-301000),false);
 assert.equal(exports.verifyProviderRequest(body,timestamp,'invalid',now),false);
});
