/** Matches Frente 1 comparison-presentation.ts wire contract by structure.
 * That file only exists on its isolated branch until Frente 6 reconciles it.
 * NEVER pass the raw return of compareSavedAttempts to a browser component:
 * its decisions include private free-text reasons.
 */
type Assistance = 'guided' | 'independent';
export type PresentedDecision = {sequence:number;choice:string;label:string;
  confidenceDeclared:number;assistance:Assistance};
export type PresentedConsequences = {
  immediate:Record<string,number>;
  observedDeferred:{observedSequence:number;node:string;delta:Record<string,number>}[];
  cumulativeFromInitial:Record<string,number>;
  descriptiveSignals:('multi_metric_impact'|'mixed_signed_effects'|'observed_deferred_effect')[];
};
export type PresentedComparisonNode = {
  node:string;title:string;presence:'both'|'left_only'|'right_only';
  left:PresentedDecision|null;right:PresentedDecision|null;
  differences:{choiceChanged:boolean|null;reasonChanged:boolean|null;
    confidenceDelta:number|null;sequenceDelta:number|null;assistanceChanged:boolean|null};
  consequences:{left:PresentedConsequences|null;right:PresentedConsequences|null};
};
export type SavedComparison = {
  schemaVersion:1;kind:'saved_attempt_comparison_presentation';
  scenario:string;version:number;
  left:{id:string;revision:number};right:{id:string;revision:number};
  basis:'same_scenario_version';causalBasis:'scenario_rule_replay';
  outcomesAreSimulated:true;confidenceIsSelfReported:true;
  requiresReview:true;grantsIndependentEvidence:false;reasonTextIncluded:false;
  summary:{sharedNodes:number;leftOnlyNodes:number;rightOnlyNodes:number;
    changedChoices:number;changedReasons:number;changedAssistance:number};
  nodes:PresentedComparisonNode[];
  metrics:{metric:string;left:number;right:number;difference:number}[];
  assistance:{left:{guided:number;independent:number};right:{guided:number;independent:number}};
};
export type ComparisonView =
  | {kind:'loading'|'empty'|'error'|'denied'|'unavailable'}
  | {kind:'ready';source:'authorized_personal_comparison';comparison:SavedComparison};

const record=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const keys=(v:Record<string,unknown>,allowed:readonly string[])=>Object.keys(v).every(k=>allowed.includes(k));
const id=(v:unknown):v is string=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v);
const text=(v:unknown):v is string=>typeof v==='string'&&v.length>0&&v.length<=1000;
const whole=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=0;
const signed=(v:unknown):v is number=>Number.isFinite(v);
const validRef=(v:unknown):boolean=>record(v)&&keys(v,['id','revision'])&&id(v.id)&&whole(v.revision);
const validAssistance=(v:unknown):boolean=>record(v)&&keys(v,['guided','independent'])&&whole(v.guided)&&whole(v.independent);
const validSide=(v:unknown):v is PresentedDecision=>record(v)&&
  keys(v,['sequence','choice','label','confidenceDeclared','assistance'])&&
  whole(v.sequence)&&v.sequence>0&&id(v.choice)&&text(v.label)&&
  signed(v.confidenceDeclared)&&v.confidenceDeclared>=0&&v.confidenceDeclared<=100&&
  (v.assistance==='guided'||v.assistance==='independent');
const finiteMetrics=(v:unknown):v is Record<string,number>=>record(v)&&Object.keys(v).length<=128&&
  Object.entries(v).every(([key,value])=>id(key)&&signed(value));
const consequences=(v:unknown):v is PresentedConsequences=>record(v)&&
  keys(v,['immediate','observedDeferred','cumulativeFromInitial','descriptiveSignals'])&&
  finiteMetrics(v.immediate)&&finiteMetrics(v.cumulativeFromInitial)&&
  Array.isArray(v.observedDeferred)&&v.observedDeferred.length<=4096&&
  v.observedDeferred.every(e=>record(e)&&keys(e,['observedSequence','node','delta'])&&
    whole(e.observedSequence)&&e.observedSequence>0&&id(e.node)&&finiteMetrics(e.delta))&&
  Array.isArray(v.descriptiveSignals)&&v.descriptiveSignals.length<=3&&
  v.descriptiveSignals.every(s=>['multi_metric_impact','mixed_signed_effects','observed_deferred_effect'].includes(s));
const validDifference=(v:unknown,a:PresentedDecision|null,b:PresentedDecision|null):boolean=>{
  if(!record(v)||!keys(v,['choiceChanged','reasonChanged','confidenceDelta','sequenceDelta','assistanceChanged'])||
    Object.keys(v).length!==5)return false;
  if(!a||!b)return Object.values(v).every(x=>x===null);
  return v.choiceChanged===(a.choice!==b.choice)&&typeof v.reasonChanged==='boolean'&&
    signed(v.confidenceDelta)&&Math.abs((b.confidenceDeclared-a.confidenceDeclared)-(v.confidenceDelta as number))<1e-8&&
    v.sequenceDelta===b.sequence-a.sequence&&v.assistanceChanged===(a.assistance!==b.assistance);
};
/** Fail-closed redaction and shape check, NOT authentication or policy proof. */
export function validComparison(value:unknown):value is SavedComparison{
  if(!record(value)||!keys(value,['schemaVersion','kind','scenario','version','left','right','basis',
    'causalBasis','outcomesAreSimulated','confidenceIsSelfReported','requiresReview',
    'grantsIndependentEvidence','reasonTextIncluded','summary','nodes','metrics','assistance'])||
    value.kind!=='saved_attempt_comparison_presentation'||value.schemaVersion!==1||
    !id(value.scenario)||!whole(value.version)||value.version<1||!validRef(value.left)||!validRef(value.right)||
    (value.left as {id:string}).id===(value.right as {id:string}).id||
    value.basis!=='same_scenario_version'||value.causalBasis!=='scenario_rule_replay'||
    value.outcomesAreSimulated!==true||value.confidenceIsSelfReported!==true||
    value.requiresReview!==true||value.grantsIndependentEvidence!==false||
    value.reasonTextIncluded!==false||!record(value.summary)||!Array.isArray(value.nodes)||
    !Array.isArray(value.metrics)||value.nodes.length>1024||value.metrics.length>128||
    !record(value.assistance)||!keys(value.assistance,['left','right'])||
    !validAssistance(value.assistance.left)||!validAssistance(value.assistance.right))return false;
  const nodeIds=new Set<string>();
  const counts={sharedNodes:0,leftOnlyNodes:0,rightOnlyNodes:0,changedChoices:0,changedReasons:0,changedAssistance:0};
  let observed=0;
  for(const row of value.nodes){
    if(!record(row)||!keys(row,['node','title','presence','left','right','differences','consequences'])||
      !id(row.node)||nodeIds.has(row.node)||!text(row.title)||
      !(row.left===null||validSide(row.left))||
      !(row.right===null||validSide(row.right))||(!row.left&&!row.right)||
      !['both','left_only','right_only'].includes(String(row.presence))||!record(row.consequences)||
      !keys(row.consequences,['left','right'])||
      !validDifference(row.differences,row.left as PresentedDecision|null,row.right as PresentedDecision|null)||
      !(row.consequences.left===null||consequences(row.consequences.left))||
      !(row.consequences.right===null||consequences(row.consequences.right))||
      Boolean(row.left)!==Boolean(row.consequences.left)||
      Boolean(row.right)!==Boolean(row.consequences.right))return false;
    const expected=row.left?(row.right?'both':'left_only'):'right_only';
    if(row.presence!==expected)return false;
    nodeIds.add(row.node);
    if(expected==='both')counts.sharedNodes++;
    else if(expected==='left_only')counts.leftOnlyNodes++;else counts.rightOnlyNodes++;
    if((row.differences as Record<string,unknown>).choiceChanged===true)counts.changedChoices++;
    if((row.differences as Record<string,unknown>).reasonChanged===true)counts.changedReasons++;
    if((row.differences as Record<string,unknown>).assistanceChanged===true)counts.changedAssistance++;
    const left=row.consequences.left as PresentedConsequences|null;
    const right=row.consequences.right as PresentedConsequences|null;
    observed+=(left?.observedDeferred.length??0)+(right?.observedDeferred.length??0);
    if(observed>4096)return false;
  }
  if(!keys(value.summary,Object.keys(counts))||Object.keys(counts).some(k=>value.summary[k]!==counts[k as keyof typeof counts]))return false;
  const metrics=new Set<string>();
  for(const row of value.metrics){
    if(!record(row)||!keys(row,['metric','left','right','difference'])||!id(row.metric)||metrics.has(row.metric)||
      !signed(row.left)||!signed(row.right)||!signed(row.difference)||
      Math.abs(((row.right as number)-(row.left as number))-(row.difference as number))>1e-7)return false;
    metrics.add(row.metric);
  }
  return true;
}

export const COMPARISON_PAGE_SIZE=6;
export function comparisonPage(decisions:readonly PresentedComparisonNode[],requestedPage:number){
  const total=decisions.length,pageCount=Math.max(1,Math.ceil(total/COMPARISON_PAGE_SIZE));
  const page=Number.isFinite(requestedPage)?Math.max(0,Math.min(pageCount-1,Math.trunc(requestedPage))):0;
  const start=page*COMPARISON_PAGE_SIZE,end=Math.min(total,start+COMPARISON_PAGE_SIZE);
  return {page,pageCount,start,end,total,rows:decisions.slice(start,end)};
}
