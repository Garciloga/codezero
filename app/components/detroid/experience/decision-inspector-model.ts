import type {Journey} from '../../../../lib/detroid/retrospective';
import {clampTreeIndex} from './tree-projection.ts';
import {canExposeCurrentChoiceLabels} from './choice-visibility.ts';

const validKey=(key:string)=>/^[a-zA-Z0-9_-]{1,100}$/.test(key)&&!['__proto__','prototype','constructor'].includes(key);
const plain=(value:unknown):value is Record<string,unknown>=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const numberAt=(map:Record<string,unknown>,key:string)=>{
 const value=Object.getOwnPropertyDescriptor(map,key)?.value;
 return typeof value==='number'&&Number.isFinite(value)?value:null;
};
export type InspectorMetric={metric:string;before:number|null;after:number|null;change:number|null};
/** Observed snapshots only: difference includes any already-triggered deferred effects.
 * Missing keys are unknown, signed values stay signed and overflow stays unavailable. */
export function inspectorMetrics(before:unknown,after:unknown):InspectorMetric[]{
 const a=plain(before)?before:{},b=plain(after)?after:{};
 return [...new Set([...Object.keys(a),...Object.keys(b)])].filter(validKey).slice(0,128).map(metric=>{
  const first=numberAt(a,metric),last=numberAt(b,metric),difference=first===null||last===null?null:last-first;
  return {metric,before:first,after:last,change:difference!==null&&Number.isFinite(difference)?difference:null};
 });
}
/** Name allowlist for the SERVER surface. Only already-observed keys can receive labels. */
export function observedMetricRows(path:Pick<Journey,'nodes'>|null):{metric:string}[]{
 const keys=new Set<string>();
 for(const node of path?.nodes??[]){
  if(!node.decision)continue;
  for(const row of inspectorMetrics(node.decision.before,node.decision.after)){if(row.before===null&&row.after===null)continue;keys.add(row.metric);if(keys.size===128)return [...keys].map(metric=>({metric}));}
 }
 return [...keys].map(metric=>({metric}));
}
/** Already-authorized Journey only. Never accepts Scenario, rubrics or unvisited nodes. */
export function decisionInspector(path:Journey|null,index:number){
 if(!path?.nodes.length)return null;
 const selected=clampTreeIndex(index,path.nodes.length),node=path.nodes[selected],decision=node.decision;
 const metrics=decision?inspectorMetrics(decision.before,decision.after):[];
 const recorded=new Set(path.nodes.flatMap(n=>n.decision?[n.decision.sequence]:[]));
 const effects=(decision?.effects??[]).filter(effect=>effect.observedSequence===decision?.sequence&&
  Number.isSafeInteger(effect.causeSequence)&&effect.causeSequence>0&&effect.causeSequence<=effect.observedSequence&&recorded.has(effect.causeSequence))
  .map(effect=>({key:effect.key,causeSequence:effect.causeSequence,observedSequence:effect.observedSequence,
   delta:inspectorMetrics({},effect.delta).map(row=>({metric:row.metric,value:row.after}))}));
 // Inspector, canvas and mobile stages must agree on the exact nullable current-decision contract.
 const current=canExposeCurrentChoiceLabels(path,selected);
 return {selected,title:node.title,status:node.status,
  decision:decision?{label:decision.label,reason:decision.reason,confidence:decision.confidence,assistance:decision.assistance}:null,
  metrics,effects,risk:metrics.find(row=>row.metric==='risk')??null,current,
  choices:current?path.choices.map(choice=>({id:choice.id,label:choice.label})):[]};
}
