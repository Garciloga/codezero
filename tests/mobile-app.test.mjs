import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import {loadTs} from './helpers/load-typescript.mjs';
const SW=fs.readFileSync('public/sw.js','utf8');
/** Runs the service worker in a sandbox with fake caches/fetch to observe what it stores. */
async function sandbox({online=true}={}){
 const stores=new Map(),handlers={},fetched=[];
 const store=name=>{if(!stores.has(name))stores.set(name,new Map());const m=stores.get(name);return {put:async(k,v)=>{m.set(typeof k==='string'?k:new URL(k.url).pathname,v);},addAll:async list=>{for(const k of list)m.set(k,{ok:true,url:k});},match:async k=>m.get(typeof k==='string'?k:new URL(k.url).pathname)};};
 const caches={open:async n=>store(n),keys:async()=>[...stores.keys()],delete:async n=>stores.delete(n),match:async(k,{cacheName}={})=>stores.has(cacheName)?store(cacheName).match(k):undefined};
 const Resp={error:()=>({error:true})};
 const fetch=async req=>{const r=typeof req==='string'?{url:'https://app.test'+req}:req;fetched.push(r);if(!online)throw TypeError('offline');return {ok:true,type:'basic',redirected:false,text:async()=>'',clone(){return this;},url:r.url,credentials:r.credentials};};
 class Request{constructor(url,init={}){this.url='https://app.test'+url;Object.assign(this,init);}}
 const self={location:{origin:'https://app.test'},addEventListener:(t,f)=>{handlers[t]=f;},skipWaiting:async()=>{},clients:{claim:async()=>{}}};
 vm.runInNewContext(SW,{self,caches,fetch,Request,Response:Resp,URL,Set});
 const run=async(type,extra={})=>{let p;handlers[type]({...extra,waitUntil:x=>{p=x;},respondWith:x=>{p=x;}});return p;};
 return {stores,fetched,run,handlers};
}
const req=(path,mode='no-cors',method='GET')=>({request:{url:'https://app.test'+path,mode,method}});
test('install caches only the logged-out offline page and icons',async()=>{
 const s=await sandbox();await s.run('install');
 const shell=[...s.stores.values()][0];assert.deepEqual([...shell.keys()].sort(),['/icon-192.png','/icon-512.png','/icon-maskable-512.png','/offline']);
 assert.equal(s.fetched[0].credentials,'omit');
});
test('pages and API are never cached; static assets are; offline navigation falls back',async()=>{
 const s=await sandbox();await s.run('install');
 const before=()=>[...s.stores.values()].reduce((n,m)=>n+m.size,0),n0=before();
 await s.run('fetch',req('/growth','navigate'));assert.equal(before(),n0);
 assert.equal(await s.run('fetch',req('/api/tool-labs/attempt')),undefined);
 assert.equal(await s.run('fetch',req('/api/x','no-cors','POST')),undefined);
 assert.equal(await s.run('fetch',{request:{url:'https://evil.test/a.js',mode:'no-cors',method:'GET'}}),undefined);
 await s.run('fetch',req('/_next/static/chunks/app.js'));assert.equal(before(),n0+1);
 const off=await sandbox({online:false});await (await sandbox()).run('install');
 off.stores.set('garciloga-shell-v2',new Map([['/offline',{offline:true}]]));
 assert.deepEqual(await off.run('fetch',req('/dashboard','navigate')),{offline:true});
});
test('activate removes old garciloga caches only',async()=>{
 const s=await sandbox();s.stores.set('garciloga-shell-v0',new Map());s.stores.set('other-app',new Map());await s.run('activate');
 assert.ok(!s.stores.has('garciloga-shell-v0'));assert.ok(s.stores.has('other-app'));
});
test('service worker headers, private routes and manifest',()=>{
 const cfg=fs.readFileSync('next.config.ts','utf8');assert.match(cfg,/source: "\/sw\.js"/);assert.match(cfg,/no-cache, no-store, must-revalidate/);
 for(const r of ['tool-labs','role-skills','growth','internal'])assert.match(cfg,new RegExp(`"${r}"`));
 const m=fs.readFileSync('app/manifest.ts','utf8');assert.match(m,/scope: "\/"/);assert.match(m,/shortcuts/);
 assert.match(fs.readFileSync('app/layout.tsx','utf8'),/GARCILOGA_PWA!=='0'/);
});
test('download names are safe on every phone',()=>{
 const {contentDisposition,downloadHeaders}=loadTs('lib/download.ts');
 assert.equal(contentDisposition('diploma-bloque-1.pdf'),`attachment; filename="diploma-bloque-1.pdf"; filename*=UTF-8''diploma-bloque-1.pdf`);
 const v=contentDisposition('Evaluación "x"\r\n/../año.pdf');assert.doesNotMatch(v,/[\r\n]/);assert.match(v,/filename="Evaluacion-x\.\.ano\.pdf"/);assert.match(v,/filename\*=UTF-8''Evaluaci%C3%B3n%20x\.\.a%C3%B1o\.pdf/);
 assert.equal(downloadHeaders('a.pdf','application/pdf')['Cache-Control'],'private, no-store');
});
test('diploma PDF reads only the signed-in person diploma',()=>{
 const src=fs.readFileSync('app/api/diplomas/[level]/pdf/route.ts','utf8');
 assert.match(src,/auth\.getUser\(\)/);assert.match(src,/eq\('user_id',user\.id\)/);assert.doesNotMatch(src,/createAdminSupabase/);
});
