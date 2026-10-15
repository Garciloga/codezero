import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
const source=fs.readFileSync(new URL('../app/auth/callback/route.ts',import.meta.url),'utf8');
const shared={};new Function('exports',ts.transpileModule(fs.readFileSync(new URL('../lib/localization/shared.ts',import.meta.url),'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText)(shared);
const compiled=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
for(const [state,status,title] of [['verified',200,'Correo verificado'],['invalid',400,'Este enlace no es válido o ya venció'],['unavailable',503,'No pudimos confirmar el correo en este momento']])test('confirmation HTTP state '+state,async()=>{
 const exports={};let seen;
 new Function('require','exports',compiled)(name=>name.includes('localization/server')?{uiMessages:async()=>({})}:name.includes('localization/shared')?shared:name.includes('supabase-server')?{createServerSupabase:async()=>({})}:{confirmSignup:async url=>{seen=url;return state;}},exports);
 const url='https://pilot.example/auth/callback?code=private-code&next=https://untrusted.example';
 const response=await exports.GET(new Request(url));const html=await response.text();
 assert.equal(seen,url);assert.equal(response.status,status);assert.ok(html.includes('<h1>'+title+'</h1>'));
 assert.ok(!html.includes('private-code'));assert.ok(!html.includes('untrusted.example'));
 assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');assert.match(response.headers.get('Cache-Control'),/no-store/);
 assert.match(html,/min-height:44px/);assert.match(html,/#09634D/);assert.match(html,/#FF8A5B/);
 assert.ok(html.includes('href="/login"'));assert.ok(html.includes('name="viewport"'));
 if(state!=='verified')assert.ok(!html.includes('<h1>Correo verificado</h1>'));
});
test('confirmation respects the selected language and escapes translated HTML',async()=>{
 for(const locale of ['en','pt','fr']){
  const exports={};
  const messages=JSON.parse(fs.readFileSync(new URL('../lib/localization/'+locale+'-client-extension.json',import.meta.url),'utf8'));
  messages['Tu correo ha sido verificado. Ya puedes iniciar sesión.']='<img src=x onerror=alert(1)>';
  new Function('require','exports',compiled)(name=>name.includes('localization/server')?{uiMessages:async()=>messages}:name.includes('localization/shared')?shared:name.includes('supabase-server')?{createServerSupabase:async()=>({})}:{confirmSignup:async()=> 'verified'},exports);
  const response=await exports.GET(new Request('https://pilot.example/auth/callback?code=a',{headers:{cookie:'codezero_locale='+locale}}));const html=await response.text();
  assert.ok(html.includes(messages['Correo verificado']));assert.ok(html.includes('lang="'+shared.LANGUAGE_TAGS[locale]+'"'));
  assert.ok(html.includes('&lt;img'));assert.ok(!html.includes('<img'));
 }
});
