import test from 'node:test';
import assert from 'node:assert/strict';
import {loadTs} from './helpers/load-typescript.mjs';
const {readOwnCareerGPS}=loadTs('lib/future-modules/career-gps-service.ts');
const {COMPETENCIES}=loadTs('lib/competency-matrix.ts');
const keys=Object.keys(COMPETENCIES);
const now=new Date('2026-10-28T13:00:00Z');
const profile=(version=1)=>({position_key:'customer_success',version,
  expected:Object.fromEntries(keys.map(k=>[k,3])),
  weights:Object.fromEntries(keys.map(k=>[k,'high']))});
const person=()=>({
  profile:profile(),profiles:[profile(),profile(2)],
  competencyView:{readAt:now.toISOString(),context:{kind:'organization',id:'org_1'},
    competencies:keys.map((key,i)=>({key,independentCaseCount:i===0?4:1,
      evidenceCount:i===0?4:1,validatedLevel:i===0?3:2,
      lastReviewedAt:'2026-10-28T12:00:00Z',coverageState:'sufficient'}))},
});
const session={user:{id:'user_1'}};
const deps=(overrides={})=>({
  readPerson:async(_session,user,org)=>{assert.equal(user,'user_1');assert.equal(org,'org_1');return person()},
  readCatalog:async(_session,org)=>({organizationId:org,matrixRevision:'matrix_1',catalogRevision:'catalog_1',
    assertCurrent:(a,b)=>{if(a!=='matrix_1'||b!=='catalog_1')throw Error('STALE')},
    resolve:key=>key==='lesson_1'?{activityKey:key,competencyKeys:[keys[1]],
      kind:'formative_context',isEvidence:false,matrixRevision:'matrix_1',catalogRevision:'catalog_1'}:null,
  }),
  activities:()=>[{key:'lesson_1',title:'Práctica publicada',competencies:[keys[1]]},
    {key:'draft_1',title:'Borrador',competencies:[keys[1]]}],
  ...overrides,
});
test('Career GPS uses own RLS subject and highest authorized profile version',async()=>{
 const r=await readOwnCareerGPS(session,{organizationId:'org_1',now},deps());
 assert.equal(r.ok,true);assert.equal(r.value.positionKey,'customer_success');
 assert.equal(r.value.positionVersion,2);assert.equal(r.value.availablePositions.length,1);
 assert.equal(r.value.awardsCompetency,false);assert.equal(r.value.isHiringRecommendation,false);
 assert.equal(r.value.gaps.length,keys.length);
 const first=r.value.gaps.find(g=>g.competencyId===keys[0]);
 const second=r.value.gaps.find(g=>g.competencyId===keys[1]);
 assert.equal(first.gap,0);assert.deepEqual(first.activities,[]);
 assert.equal(second.currentVerifiedLevel,null);
 assert.deepEqual(second.activities,[{key:'lesson_1',title:'Práctica publicada',href:null}]);
 assert.equal('evidence' in r.value,false);
});
test('unauthenticated and arbitrary target requests denied without reads',async()=>{
 let called=false;const spy=deps({readPerson:async()=>{called=true;return person()}});
 assert.equal((await readOwnCareerGPS(null,{organizationId:'org_1',now},spy)).reason,'FORBIDDEN');
 assert.equal(called,false);
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',targetPositionKey:'invented',now},deps())).reason,'INVALID_REQUEST');
});
test('read denies another organization even when data provider misbehaves',async()=>{
 const other=await readOwnCareerGPS(session,{organizationId:'org_1',now},
  deps({readPerson:async()=>({...person(),competencyView:{...person().competencyView,
    context:{kind:'organization',id:'org_2'}}})}));
 assert.equal(other.reason,'INVALID_EVIDENCE');
});
test('catalog missing and corrupt activities do not create fake suggestions',async()=>{
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',now},
  deps({readCatalog:async()=>null}))).reason,'UNAVAILABLE');
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',now},
  deps({activities:()=>[{key:'lesson_1',title:'One',competencies:[keys[1]]},{key:'lesson_1',title:'Two',competencies:[keys[1]]}]}))).reason,'UNAVAILABLE');
});
test('missing profiles, invalid clock and catalog failure are fail-closed',async()=>{
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',now:new Date('invalid')},deps())).reason,'INVALID_REQUEST');
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',now},
  deps({readPerson:async()=>({...person(),profiles:[]})}))).reason,'INVALID_REQUEST');
 assert.equal((await readOwnCareerGPS(session,{organizationId:'org_1',now},
  deps({readCatalog:async()=>{throw Error('DB_UNAVAILABLE')}}))).reason,'UNAVAILABLE');
});

test('personal scope uses only individual evidence without borrowing a company view',async()=>{
 const individual=person();
 individual.competencyView.context={kind:'individual',id:null};
 const personalDeps=deps({
   readPerson:async(s,user,scope)=>{assert.equal(s.user.id,user);assert.equal(scope,'personal');return individual;},
   readCatalog:async(_s,scope)=>({organizationId:scope,matrixRevision:'matrix_1',
     catalogRevision:'catalog_1',assertCurrent(){},resolve:()=>null}),
 });
 const personal=await readOwnCareerGPS(session,{organizationId:'personal',now},personalDeps);
 assert.equal(personal.ok,true);assert.equal(personal.value.isHiringRecommendation,false);
 const injected=await readOwnCareerGPS(session,{organizationId:'personal',now},
   deps({readPerson:async()=>person()}));
 assert.equal(injected.reason,'INVALID_EVIDENCE');
});
