import test from 'node:test';
import assert from 'node:assert/strict';
import {harkatSelfTestQaEnvironment,HARKAT_SELF_TEST_QA_PROJECT_REF} from '../lib/harkat/communications-test-qa.ts';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const qa={
 VERCEL_ENV:'preview',
 HARKAT_TEST_EXPECTED_SUPABASE_PROJECT_REF:HARKAT_SELF_TEST_QA_PROJECT_REF,
 NEXT_PUBLIC_SUPABASE_URL:'https://'+HARKAT_SELF_TEST_QA_PROJECT_REF+'.supabase.co'
};
test('Only the specific QA project URL in a Preview deployment can activate an owner self-test',()=>{
 assert.equal(harkatSelfTestQaEnvironment(qa),true);
 assert.equal(harkatSelfTestQaEnvironment({...qa,VERCEL_ENV:'production'}),false);
 assert.equal(harkatSelfTestQaEnvironment({...qa,NEXT_PUBLIC_SUPABASE_URL:'https://kwfzhpapvpdatdfwhouf.supabase.co'}),false);
 assert.equal(harkatSelfTestQaEnvironment({...qa,HARKAT_TEST_EXPECTED_SUPABASE_PROJECT_REF:'kwfzhpapvpdatdfwhouf'}),false);
 assert.equal(harkatSelfTestQaEnvironment({...qa,NEXT_PUBLIC_SUPABASE_URL:'https://lfbviwinvgcydgcpfezp.supabase.co.evil.test'}),false);
 assert.equal(harkatSelfTestQaEnvironment({...qa,NEXT_PUBLIC_SUPABASE_URL:'http://lfbviwinvgcydgcpfezp.supabase.co'}),false);
 assert.equal(harkatSelfTestQaEnvironment({}),false);
});
test('Owner action and test visibility both require isolated QA; provider cannot be reached if guard is false',()=>{
 const endpoint=read('app/api/admin/crm/comunicaciones/prueba/route.ts');
 const page=read('app/admin/crm/comunicaciones/[id]/page.tsx');
 assert.match(endpoint,/if\(!harkatSelfTestQaEnvironment\(\)\)return new Response/);
 assert.ok(endpoint.indexOf('if(!harkatSelfTestQaEnvironment())')<endpoint.indexOf('const admin=createAdminSupabase()'));
 assert.match(page,/testEnabled=harkatSelfTestQaEnvironment\(\)&&Boolean/);
});
