import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import ts from 'typescript';
function load(path, mocks) {
  const compiled=ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const module={exports:{}};
  new Function('require','module','exports',compiled)(name=>{if(!(name in mocks))throw Error('Missing mock '+name);return mocks[name];},module,module.exports);
  return module.exports;
}
function jar(initial=[]) {
 const values=new Map(initial.map(c=>[c.name,c]));
 return {getAll:()=>[...values.values()],set:(name,value,options={})=>{const c=typeof name==='object'?name:{name,value,...options};values.set(c.name,c);},toString:()=>[...values.values()].map(c=>c.name+'='+c.value).join('; ')};
}
class NextResponse extends Response {
 constructor(body,options){super(body,options);this.cookies=jar();}
 static next(options){const r=new NextResponse();r.forwarded=options.request.headers;return r;}
}
const cookie=(value)=>({name:'sb-qa-auth-token',value});
function setup(run) {
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://qa.example.test';process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY='public-test-key';
 let calls=0;
 const {refreshSession}=load('lib/session-proxy.ts',{'next/server':{NextResponse},'@supabase/ssr':{createServerClient:(_u,_k,options)=>{calls++;return {auth:{getClaims:()=>run(options.cookies)}};}}});
 return {refreshSession,calls:()=>calls};
}
test('anonymous public requests avoid Auth and retain routing headers',async()=>{
 const s=setup(()=>{throw Error('must not call');});const headers=new Headers({'x-garciloga-path':'/'});
 const r=await s.refreshSession({cookies:jar()},headers);assert.equal(s.calls(),0);assert.equal(r.forwarded.get('x-garciloga-path'),'/');assert.equal(r.headers.has('cache-control'),false);
});

test('public images avoid Auth but an API image still verifies the session',async()=>{
 const s=setup(async()=>({error:null}));
 await s.refreshSession({cookies:jar([cookie('valid')])},new Headers({'x-garciloga-path':'/executive-horizon.svg'}));assert.equal(s.calls(),0);
 await s.refreshSession({cookies:jar([cookie('valid')])},new Headers({'x-garciloga-path':'/api/private/image.png'}));assert.equal(s.calls(),1);
});
test('renewed tokens reach both Server Components and browser with options and no cache',async()=>{
 const s=setup(async cookies=>{cookies.setAll([{...cookie('rotated'),options:{secure:true,sameSite:'lax',path:'/'}}]);return {data:{user:{id:'a'}},error:null};});
 const req={cookies:jar([cookie('expired')])};const r=await s.refreshSession(req,new Headers({'x-garciloga-path':'/inicio'}));
 assert.equal(req.cookies.getAll()[0].value,'rotated');assert.match(r.forwarded.get('cookie'),/rotated/);assert.equal(r.cookies.getAll()[0].secure,true);assert.equal(r.forwarded.get('x-garciloga-path'),'/inicio');assert.match(r.headers.get('cache-control'),/private, no-store/);
});
test('chunk replacement retains deletions and multiple setAll calls',async()=>{
 const s=setup(async c=>{c.setAll([{name:'sb-qa-auth-token.0',value:'',options:{maxAge:0}},{name:'sb-qa-auth-token.1',value:'',options:{maxAge:0}}]);c.setAll([{...cookie('new'),options:{path:'/'}}]);return {error:null};});
 const r=await s.refreshSession({cookies:jar([{name:'sb-qa-auth-token.0',value:'old'}])},new Headers());assert.equal(r.cookies.getAll().length,3);assert.equal(r.cookies.getAll()[0].maxAge,0);
});
test('two simultaneous requests never share their cookies',async()=>{
 const s=setup(async c=>{const value=c.getAll()[0].value;await new Promise(resolve=>setTimeout(resolve,value==='a'?10:1));c.setAll([{...cookie(value+'-new'),options:{path:'/'}}]);return {error:null};});
 const out=await Promise.all(['a','b'].map(value=>s.refreshSession({cookies:jar([cookie(value)])},new Headers())));assert.deepEqual(out.map(r=>r.cookies.getAll()[0].value),['a-new','b-new']);
});
test('invalid session cookie removal is returned to browser',async()=>{
 const s=setup(async c=>{c.setAll([{...cookie(''),options:{maxAge:0}}]);return {data:{user:null},error:{code:'refresh_token_not_found'}};});const r=await s.refreshSession({cookies:jar([cookie('invalid')])},new Headers());assert.equal(r.cookies.getAll()[0].maxAge,0);assert.match(r.headers.get('cache-control'),/no-store/);
});
test('transient Auth exception fails closed without deleting cookies',async()=>{
 const s=setup(async()=>{throw Error('offline');});const req={cookies:jar([cookie('keep')])};const r=await s.refreshSession(req,new Headers());assert.equal(r.status,503);assert.equal(req.cookies.getAll()[0].value,'keep');assert.equal(r.cookies.getAll().length,0);
});

test('a hanging signature check returns 503 at the deadline and preserves the session',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});
 const s=setup(()=>new Promise(()=>{}));const req={cookies:jar([cookie('keep')])};
 const pending=s.refreshSession(req,new Headers());t.mock.timers.tick(8001);
 const response=await pending;assert.equal(response.status,503);assert.equal(req.cookies.getAll()[0].value,'keep');assert.match(await response.text(),/verificación/);
});
test('signout rejects untrusted requests and exposes failure rather than a success redirect',async()=>{
 let trusted=false,calls=0,fail=true;
 const {POST}=load('app/api/auth/signout/route.ts',{
  '../../../../lib/operation-observability':{observeOperation:(_name,fn)=>fn},
  '../../../../lib/supabase-server':{createServerSupabase:async()=>({auth:{signOut:async options=>{calls++;assert.equal(options.scope,'global');return {error:fail?{code:'offline'}:null};}}})},
  '../../../../lib/security':{isTrustedBrowserRequest:()=>trusted},
  'next/server':{NextResponse:{redirect:(url,status)=>new Response(null,{status,headers:{location:String(url)}})}}
 });
 const request=new Request('https://qa.example.test/api/auth/signout',{method:'POST'});
 assert.equal((await POST(request)).status,403);assert.equal(calls,0);
 trusted=true;let response=await POST(request);assert.equal(response.status,503);assert.equal(response.headers.has('location'),false);assert.match(response.headers.get('cache-control'),/no-store/);
 fail=false;response=await POST(request);assert.equal(response.status,303);assert.match(response.headers.get('location'),/\/login$/);assert.match(response.headers.get('cache-control'),/no-store/);
});
