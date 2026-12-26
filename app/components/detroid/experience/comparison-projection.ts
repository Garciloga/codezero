import type {ComparisonPresentation} from '../../../../lib/detroid/comparison-presentation';
import {validPresentationDifferences} from './comparison-differences.ts';

/** The server must authorize BOTH attempt revisions and deliver a REDACTED DTO.
 * This validator is a serialization defense, not authentication or RLS. */
export type SavedComparison=ComparisonPresentation;
export type ComparisonView=
 | {kind:'loading'|'empty'|'error'|'denied'|'unavailable'}
 | {kind:'ready';source:'authorized_personal_comparison';comparison:SavedComparison};

export const COMPARISON_PAGE_SIZE=6;
export type ComparisonPage={
 page:number;pageCount:number;start:number;end:number;total:number;
 rows:SavedComparison['nodes'];
};
const forbidden=new Set(['__proto__','constructor','prototype']);
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const exact=(v:unknown,keys:readonly string[]):v is Record<string,unknown>=>{
 if(!object(v))return false;
 const prototype=Object.getPrototypeOf(v);
 if(prototype!==Object.prototype&&prototype!==null)return false;
 const own=Reflect.ownKeys(v);
 return own.length===keys.length&&own.every(key=>
   typeof key==='string'&&keys.includes(key)&&!forbidden.has(key)&&
   !!Object.getOwnPropertyDescriptor(v,key)?.enumerable&&
   Object.hasOwn(Object.getOwnPropertyDescriptor(v,key)!, 'value'));
};
const validText=(v:unknown,max=2048):v is string=>typeof v==='string'&&v.length>0&&v.length<=max;
const count=(v:unknown,max=100_000)=>Number.isSafeInteger(v)&&Number(v)>=0&&Number(v)<=max;
const identifier=(v:unknown)=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v)&&!forbidden.has(v);
const reference=(v:unknown)=>exact(v,['id','revision'])&&identifier(v.id)&&count(v.revision);
const assistance=(v:unknown)=>exact(v,['guided','independent'])&&count(v.guided)&&count(v.independent);
const side=(v:unknown)=>v===null||(exact(v,['sequence','choice','label','confidenceDeclared','assistance'])
 &&count(v.sequence)&&Number(v.sequence)>0&&validText(v.choice,100)&&validText(v.label)
 &&typeof v.confidenceDeclared==='number'&&Number.isFinite(v.confidenceDeclared)
 &&v.confidenceDeclared>=0&&v.confidenceDeclared<=100
 &&(v.assistance==='guided'||v.assistance==='independent'));
const booleanOrNull=(v:unknown)=>v===null||typeof v==='boolean';
const numericOrNull=(v:unknown,max:number)=>v===null||(typeof v==='number'&&Number.isFinite(v)&&Math.abs(v)<=max);
const metricMap=(v:unknown)=>{
 if(!object(v)||Object.keys(v).length>128)return false;
 const prototype=Object.getPrototypeOf(v);
 if(prototype!==Object.prototype&&prototype!==null)return false;
 return Reflect.ownKeys(v).every(key=>{
  if(typeof key!=='string'||forbidden.has(key)||!validText(key,100))return false;
  const descriptor=Object.getOwnPropertyDescriptor(v,key);
  return !!descriptor?.enumerable&&Object.hasOwn(descriptor,'value')
   &&typeof descriptor.value==='number'&&Number.isFinite(descriptor.value);
 });
};
const consequence=(v:unknown)=>{
 if(v===null)return true;
 if(!exact(v,['immediate','observedDeferred','cumulativeFromInitial','descriptiveSignals'])
   ||!metricMap(v.immediate)||!metricMap(v.cumulativeFromInitial)
   ||!Array.isArray(v.observedDeferred)||v.observedDeferred.length>4096
   ||!Array.isArray(v.descriptiveSignals)||v.descriptiveSignals.length>3)return false;
 const seen=new Set<string>();
 for(const signal of v.descriptiveSignals){
  if(typeof signal!=='string'||seen.has(signal)||
     !['multi_metric_impact','mixed_signed_effects','observed_deferred_effect'].includes(signal))return false;
  seen.add(signal);
 }
 return v.observedDeferred.every((entry:unknown)=>exact(entry,['observedSequence','node','delta'])
  &&count(entry.observedSequence)&&Number(entry.observedSequence)>0
  &&validText(entry.node,100)&&metricMap(entry.delta));
};
const differences=(v:unknown)=>exact(v,['choiceChanged','reasonChanged','confidenceDelta','sequenceDelta','assistanceChanged'])
 &&booleanOrNull(v.choiceChanged)&&booleanOrNull(v.reasonChanged)&&booleanOrNull(v.assistanceChanged)
 &&numericOrNull(v.confidenceDelta,100)&&numericOrNull(v.sequenceDelta,1024)
 &&(v.sequenceDelta===null||Number.isSafeInteger(v.sequenceDelta));
const summaryKeys=['sharedNodes','leftOnlyNodes','rightOnlyNodes','changedChoices','changedReasons','changedAssistance'] as const;
const keys=['schemaVersion','kind','scenario','version','left','right','basis','causalBasis',
 'outcomesAreSimulated','confidenceIsSelfReported','requiresReview','grantsIndependentEvidence',
 'reasonTextIncluded','summary','nodes','metrics','assistance'] as const;

/** Fail closed on ANY additional JSON key, even deep inside consequences:
 * otherwise private data could cross the server-to-client serialization boundary.
 * The service still owns authenticated authorization on both source revisions. */
export function validComparison(value:unknown):value is SavedComparison{
 try{
  if(!exact(value,keys)||value.kind!=='saved_attempt_comparison_presentation'
    ||value.schemaVersion!==1||value.reasonTextIncluded!==false
    ||value.basis!=='same_scenario_version'||value.causalBasis!=='scenario_rule_replay'
    ||value.outcomesAreSimulated!==true||value.confidenceIsSelfReported!==true
    ||value.requiresReview!==true||value.grantsIndependentEvidence!==false
    ||!validText(value.scenario,200)||!count(value.version)||Number(value.version)<1
    ||!reference(value.left)||!reference(value.right)
    ||(value.left as {id:string}).id===(value.right as {id:string}).id
    ||!Array.isArray(value.nodes)||value.nodes.length>1024
    ||!Array.isArray(value.metrics)||value.metrics.length>128
    ||!exact(value.assistance,['left','right'])||!assistance(value.assistance.left)
    ||!assistance(value.assistance.right)
    ||!exact(value.summary,summaryKeys)||!summaryKeys.every(k=>count((value.summary as Record<string,unknown>)[k],1024)))return false;
  const nodes=new Set<string>();let totalEffects=0;
  for(const row of value.nodes){
   if(!exact(row,['node','title','presence','left','right','differences','consequences'])
     ||!validText(row.node,100)||nodes.has(row.node)||!validText(row.title)
     ||!side(row.left)||!side(row.right)
     ||!['both','left_only','right_only'].includes(String(row.presence))
     ||!differences(row.differences)
     ||!validPresentationDifferences(row.differences,
       row.left as SavedComparison['nodes'][number]['left'],
       row.right as SavedComparison['nodes'][number]['right'])
     ||!exact(row.consequences,['left','right'])
     ||!consequence(row.consequences.left)||!consequence(row.consequences.right))return false;
   nodes.add(row.node);
   const delta=row.differences as SavedComparison['nodes'][number]['differences'];
   const effects=row.consequences as SavedComparison['nodes'][number]['consequences'];
   const l=row.left!==null,r=row.right!==null;
   if((row.presence==='both')!==(l&&r)||(row.presence==='left_only')!==(l&&!r)
      ||(row.presence==='right_only')!==(!l&&r))return false;
   if(!l||!r){
    if(delta.choiceChanged!==null||delta.assistanceChanged!==null||
       delta.reasonChanged!==null||delta.confidenceDelta!==null||
       delta.sequenceDelta!==null)return false;
   }else{
    if(delta.choiceChanged!==((row.left as {choice:string}).choice!==(row.right as {choice:string}).choice)||
       delta.assistanceChanged!==((row.left as {assistance:string}).assistance!==(row.right as {assistance:string}).assistance)||
       delta.confidenceDelta!==((row.right as {confidenceDeclared:number}).confidenceDeclared-(row.left as {confidenceDeclared:number}).confidenceDeclared)||
       delta.sequenceDelta!==((row.right as {sequence:number}).sequence-(row.left as {sequence:number}).sequence))return false;
   }
   totalEffects+=(effects.left?.observedDeferred.length??0)+(effects.right?.observedDeferred.length??0);
   if(totalEffects>4096)return false;
  }
  const metrics=new Set<string>();
  for(const row of value.metrics){
   if(!exact(row,['metric','left','right','difference'])
     ||!validText(row.metric,100)||metrics.has(row.metric)
     ||typeof row.left!=='number'||typeof row.right!=='number'||typeof row.difference!=='number'
     ||!Number.isFinite(row.left)||!Number.isFinite(row.right)||!Number.isFinite(row.difference)
     ||Math.abs((row.right-row.left)-row.difference)>Math.max(1,Math.abs(row.difference))*1e-9)return false;
   metrics.add(row.metric);
  }
  const t=value.summary;
  const shared=value.nodes.filter(r=>r.presence==='both').length;
  const leftOnly=value.nodes.filter(r=>r.presence==='left_only').length;
  const rightOnly=value.nodes.filter(r=>r.presence==='right_only').length;
  return t.sharedNodes===shared&&t.leftOnlyNodes===leftOnly&&t.rightOnlyNodes===rightOnly
    &&t.changedChoices===value.nodes.filter(r=>r.differences.choiceChanged===true).length
    &&t.changedReasons===value.nodes.filter(r=>r.differences.reasonChanged===true).length
    &&t.changedAssistance===value.nodes.filter(r=>r.differences.assistanceChanged===true).length;
 }catch{return false;}
}
export function comparisonPage(rows:SavedComparison['nodes'],requestedPage:number):ComparisonPage{
 const total=rows.length,pageCount=Math.max(1,Math.ceil(total/COMPARISON_PAGE_SIZE));
 const page=Number.isFinite(requestedPage)?Math.max(0,Math.min(pageCount-1,Math.trunc(requestedPage))):0;
 const start=page*COMPARISON_PAGE_SIZE,end=Math.min(total,start+COMPARISON_PAGE_SIZE);
 return {page,pageCount,start,end,total,rows:rows.slice(start,end)};
}
