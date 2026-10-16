import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {signupCallbackResponse} from '../lib/identity-access/signup-callback-response.mjs';
const require=createRequire(import.meta.url);
const ts=require('typescript');
const routeUrl=new URL('../app/auth/callback/route.ts',import.meta.url);
const source=readFileSync(routeUrl,'utf8');
const output=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function route(confirmation) {
 const exports={};
 new Function('require','exports',output)(name=>{
  if(name.endsWith('lib/supabase-server')) return {createServerSupabase:async()=>({})};
  if(name.endsWith('lib/signup-confirmation.mjs')) return {confirmSignup:async()=>confirmation};
  if(name.endsWith('lib/identity-access/signup-callback-response.mjs')) return {signupCallbackResponse};
  throw Error('Unknown import '+name);
 },exports);
 return exports.GET;
}
test('Next GET route calls callback policy and sends token-free 303 for verified signup',async()=>{
 const previous=process.env.NEXT_PUBLIC_APP_URL;
 process.env.NEXT_PUBLIC_APP_URL='https://garciloga.example';
 try {
  const result=await route('verified')(new Request('https://garciloga.example/auth/callback?code=private-pkce-code'));
  assert.equal(result.status,303);
  assert.equal(result.headers.get('location'),'https://garciloga.example/login');
  assert.equal(result.headers.get('referrer-policy'),'no-referrer');
 } finally {if(previous===undefined)delete process.env.NEXT_PUBLIC_APP_URL;else process.env.NEXT_PUBLIC_APP_URL=previous;}
});
test('Next GET route never redirects invalid tokens to an untrusted URL',async()=>{
 const previous=process.env.NEXT_PUBLIC_APP_URL;
 process.env.NEXT_PUBLIC_APP_URL='https://garciloga.example';
 try {
  const result=await route('invalid')(new Request('https://evil.example/auth/callback?code=private-pkce-code'));
  assert.equal(result.status,303);
  assert.equal(result.headers.get('location'),'https://garciloga.example/login?confirmacion=invalida');
 } finally {if(previous===undefined)delete process.env.NEXT_PUBLIC_APP_URL;else process.env.NEXT_PUBLIC_APP_URL=previous;}
});
