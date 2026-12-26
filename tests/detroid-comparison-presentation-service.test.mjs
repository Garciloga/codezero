import test from 'node:test';
import assert from 'node:assert/strict';
import {comparisonPresentationService} from '../lib/detroid/comparison-presentation-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';
const cmd=(node,choice)=>({node,choice,requestId:node,reason:'Privado: el usuario explica su decisión y sus riesgos.',confidence:60,assistance:'independent'});
const original=[cmd('request','promise'),cmd('commitment','check'),cmd('review','recover')];
const alternate=[cmd('request','investigate'),cmd('findings','training'),cmd('commitment','check'),cmd('review','maintain')];
const record=(id,commands,patch={})=>({id,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,revision:commands.length,commands,...patch});
const input={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
function fixture(){
 const actor={id:'owner',active:true},rows=new Map([['left',record('left',original)],['right',record('right',alternate)]]);
 let accessAllowed=true,policyAllowed=true;
 const deps={repository:{async read(id){return structuredClone(rows.get(id)??null);}},
  async access(){return {read:accessAllowed,decide:false,configure:false};},
  async scenario(){return scenario;},
  async allowSavedComparison(){return policyAllowed;}};
 return {actor,rows,deps,service:comparisonPresentationService(deps),denyAccess:()=>accessAllowed=false,denyPolicy:()=>policyAllowed=false};
}
test('private adapter authorizes both records before returning a redacted wire DTO',async()=>{
 const f=fixture(),result=await f.service.compare(f.actor,input);
 assert.equal(result.kind,'saved_attempt_comparison_presentation');
 assert.equal(result.reasonTextIncluded,false);
 assert.equal(result.summary.sharedNodes,3);
 assert.ok(!JSON.stringify(result).includes('Privado:'));
 assert.ok(!JSON.stringify(result).includes('requestId'));
});
test('missing policy or revoked owner permission fails closed',async()=>{
 const f=fixture();delete f.deps.allowSavedComparison;
 await assert.rejects(f.service.compare(f.actor,input),/COMPARISON_FORBIDDEN/);
 const g=fixture();g.denyAccess();
 await assert.rejects(g.service.compare(g.actor,input),/NOT_FOUND/);
 const h=fixture();h.denyPolicy();
 await assert.rejects(h.service.compare(h.actor,input),/COMPARISON_FORBIDDEN/);
});
test('another owner or corporate record is never represented to this actor',async()=>{
 for(const patch of [{ownerId:'another'},{organizationId:'org-a'}]){
  const f=fixture();f.rows.set('right',{...f.rows.get('right'),...patch});
  await assert.rejects(f.service.compare(f.actor,input),/NOT_FOUND/);
 }
});
test('stale revisions cannot produce a comparison projection',async()=>{
 const f=fixture();await assert.rejects(f.service.compare(f.actor,{...input,expectedLeftRevision:2}),/REVISION_CONFLICT/);
});
test('concurrent read-only calls are deterministic and leave stored attempts intact',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const views=await Promise.all(Array.from({length:12},()=>f.service.compare(f.actor,input)));
 assert.ok(views.every(view=>JSON.stringify(view)===JSON.stringify(views[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
