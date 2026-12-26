import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const USER='session-owner';
function fixture({enabled=true,signed=true,allowed=true,error=null}={}){
 let reads=0,limiter=null;
 const {GET}=loadTs('app/api/detroid/academy/route.ts',{
  '../../../../lib/detroid/learning-server':{prismaAcademyEnabled:()=>enabled,personalPrismaLearning:async({beforeRead})=>{
   if(!signed)return null;await beforeRead(USER);reads++;if(error)throw Error(error);return {contract:'prisma.personal-learning/v1',academy:{next:[]}};
  }},
  '../../../../lib/rate-limit':{consumeRateLimit:async(key,...args)=>{limiter={key,args};return {allowed};}},
 });
 return {get:query=>GET(new Request('https://sandbox.invalid/api/detroid/academy'+query)),reads:()=>reads,limiter:()=>limiter};
}
test('disabled academy, forged context and duplicate parameters cannot load private history',async()=>{
 const f=fixture({enabled:false});assert.equal((await f.get('')).status,404);assert.equal(f.reads(),0);
 for(const query of ['?user_id=someone','?organization_id=other','?view=a&view=b']){const g=fixture();assert.equal((await g.get(query)).status,400);assert.equal(g.reads(),0);}
});
test('API binds limiter to verified identity, rejects missing sessions and limits before academic reads',async()=>{
 const f=fixture({signed:false});assert.equal((await f.get('')).status,401);assert.equal(f.reads(),0);
 const blocked=fixture({allowed:false});assert.equal((await blocked.get('')).status,429);assert.equal(blocked.reads(),0);assert.equal(blocked.limiter().key,'prisma-academy:'+USER);
});
test('authorized API is private/no-store; revocation and provider errors do not leak records',async()=>{
 const f=fixture(),r=await f.get('');assert.equal(r.status,200);assert.equal(r.headers.get('cache-control'),'private, no-store');assert.equal((await r.json()).contract,'prisma.personal-learning/v1');
 for(const [error,status,publicError]of [['FORBIDDEN',404,'NOT_FOUND'],['NOT_FOUND',404,'NOT_FOUND'],['private SQL details',503,'ACADEMY_UNAVAILABLE']]){
  const g=fixture({error}),response=await g.get('');assert.equal(response.status,status);assert.deepEqual(await response.json(),{error:publicError});
 }
});
