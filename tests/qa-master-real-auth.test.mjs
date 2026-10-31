import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runRealAccessE2E,isAnonymousLanding,isPrivilegedDenied,responseIsPrivate} from '../lib/qa-master/access-journey.mjs';

test('session and authorization results fail closed on unexpected HTTP 200',()=>{
 for(const x of [200,201,202,500]) {
  assert.equal(isAnonymousLanding(x,'/profile'),false);
  assert.equal(isPrivilegedDenied(x,'/admin'),false);
 }
 assert.equal(isAnonymousLanding(403,'/profile'),true);
 assert.equal(isAnonymousLanding(307,'/login'),true);
 assert.equal(isPrivilegedDenied(302,'/inicio'),true);
 assert.equal(isPrivilegedDenied(200,'/inicio'),true);
 assert.equal(isPrivilegedDenied(302,'/profile'),false);
 assert.equal(responseIsPrivate('private, no-store'),true);
 assert.equal(responseIsPrivate('public, max-age=60'),false);
});

test('real access journey keeps contexts separate, verifies logout and reports only non-PII outcomes',async()=>{
 const events=[];
 const origin='https://qa-approved.vercel.app';
 const fake=(role)=>{
  let loggedOut=false;
  const obj={
   role,
   async route(){events.push('protected '+role)},
   async newPage(){return {
    async goto(url){events.push('visit '+role);return {
     status:()=>200, headers:()=>({'cache-control':'private, no-store'})}},
    url:()=>origin+'/profile',
    locator:()=>({
      filter:()=>({locator:()=>({first:()=>({textContent:async()=>role+'@example.invalid'})})})
    })
   }},
   request:{
    async get(url){
     if(url.endsWith('/admin')){
      const status=role==='owner'?200:403;
      return {status:()=>status,headers:()=>({})};
     }
     if(url.endsWith('/profile'))return {status:()=>loggedOut?307:200,headers:()=>loggedOut?{location:'/login'}:{}};
     throw Error('Unexpected endpoint');
    },
    async post(url){
     if(!url.endsWith('/api/auth/signout'))throw Error('Unexpected mutation');
     loggedOut=true;events.push('logout '+role);
     return {status:()=>303};
    }
   },
   async close(){events.push('close '+role)}
  };
  return obj;
 };
 const browser={async newContext({storageState}){return fake(storageState.split('/').at(-1).replace('.json',''))}};
 const checks=await runRealAccessE2E({browser,target:new URL(origin),sessionFor:role=>'/private/'+role+'.json',installNetworkGuard:async c=>{await c.route()}});
 assert.deepEqual(checks.map(x=>[x.id,x.status]),[['real-auth','PASS'],['access-role-boundary','PASS'],['stateful-journey','PASS']]);
 assert.ok(events.includes('logout learner'));
 assert.ok(!events.includes('logout owner'));
 assert.ok(!events.includes('logout outsider'));
 const payload=JSON.stringify(checks);
 assert.ok(!payload.includes('@example.invalid'));
 assert.equal(events.filter(x=>x.startsWith('close ')).length,3);
});

test('without role storageState the journey is BLOCKED not FAIL and no browser mutation runs',async()=>{
 let touches=0;
 const browser={async newContext(){touches++;throw Error('should not run')}};
 const rows=await runRealAccessE2E({browser,target:new URL('https://qa-approved.vercel.app'),
  sessionFor:()=>null,installNetworkGuard:async()=>{}});
 assert.deepEqual(rows.map(x=>[x.id,x.status]),
 [['real-auth','BLOCKED'],['stateful-journey','BLOCKED']]);
 assert.equal(touches,0);
});

test('runner never enables account creation and limits session mutation to sign-out',()=>{
 const src=readFileSync(new URL('../scripts/qa-master.mjs',import.meta.url),'utf8');
 assert.match(src,/allowLocalSignOut&&req\.method\(\)==='POST'&&u\.pathname==='\/api\/auth\/signout'/);
 assert.match(src,/runRealAccessE2E/);
 assert.match(src,/report\.certified=false/);
 assert.doesNotMatch(src,/createUser|auth\.admin|SUPABASE_SERVICE_ROLE_KEY:env/);
});
