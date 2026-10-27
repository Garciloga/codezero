import test from 'node:test';
import assert from 'node:assert/strict';
import {savedComparisonService} from '../lib/detroid/saved-comparison-service.ts';
import {FIRST_CHAPTER as scenario} from '../lib/detroid/campaign.ts';

const command=(node,choice)=>({node,choice,requestId:node,reason:'Verifico la evidencia antes de comprometer recursos.',confidence:68,assistance:'independent'});
const first=[command('request','promise'),command('commitment','check'),command('review','recover')];
const second=[command('request','investigate'),command('findings','training'),command('commitment','check'),command('review','maintain')];
const record=(id,commands)=>({id,ownerId:'owner',organizationId:null,scenarioId:scenario.id,scenarioVersion:scenario.version,company:'Empresa',revision:commands.length,commands});
const input={leftId:'left',rightId:'right',expectedLeftRevision:3,expectedRightRevision:4};
const actor={id:'owner',active:true};

function fixture(){
 const rows=new Map([['left',record('left',first)],['right',record('right',second)]]);
 let calls=0,readTransform=(value)=>structuredClone(value),scenarioAction=()=>{};
 const deps={
  repository:{async read(id){calls++;return readTransform(rows.get(id)??null,id,calls);}},
  async access(){return {read:true,decide:false,configure:false};},
  async scenario(){scenarioAction();return scenario;},
  async allowSavedComparison(){return true;},
 };
 return {rows,deps,service:savedComparisonService(deps),
  setRead:fn=>readTransform=fn,setScenario:fn=>scenarioAction=fn};
}
const reordered=value=>{
 if(value===null)return null;
 const result=Object.fromEntries(Object.entries(structuredClone(value)).reverse());
 result.commands=result.commands.map(command=>Object.fromEntries(Object.entries(command).reverse()));
 return result;
};

test('stable canonical snapshot avoids false conflicts from changing property order',async()=>{
 const f=fixture();
 f.setRead((value,id,reads)=>reads>2?reordered(value):structuredClone(value));
 const result=await f.service.compare(actor,input);
 assert.equal(result.kind,'saved_attempt_comparison');
 assert.equal(result.left.revision,3);
 assert.equal(result.right.revision,4);
});
test('same-reference in-place command changes during async scenario fetch are detected',async()=>{
 const f=fixture();
 f.setRead(value=>value);
 f.setScenario(()=>{f.rows.get('right').commands[0].reason='El responsable alteró la justificación durante la lectura.';});
 await assert.rejects(f.service.compare(actor,input),/REVISION_CONFLICT/);
});
test('same-reference in-place policy attributes cannot silently change between reads',async()=>{
 const f=fixture();f.setRead(value=>value);
 f.setScenario(()=>{f.rows.get('right').policy={disabled:true};});
 await assert.rejects(f.service.compare(actor,input),/REVISION_CONFLICT/);
});
test('invalid non-JSON repository snapshot fails without returning a comparison',async()=>{
 const f=fixture();
 f.setRead(value=>value?{...structuredClone(value),invalid:undefined}:null);
 await assert.rejects(f.service.compare(actor,input),/INVALID_COMPARISON_SNAPSHOT/);
});
test('missing attempt still produces indistinguishable NOT_FOUND access error',async()=>{
 const f=fixture();f.rows.delete('right');
 await assert.rejects(f.service.compare(actor,input),/NOT_FOUND/);
});
test('deterministic parallel read-only calls still produce one comparison result',async()=>{
 const f=fixture(),before=JSON.stringify([...f.rows.values()]);
 const results=await Promise.all(Array.from({length:16},()=>f.service.compare(actor,input)));
 assert.ok(results.every(value=>JSON.stringify(value)===JSON.stringify(results[0])));
 assert.equal(JSON.stringify([...f.rows.values()]),before);
});
