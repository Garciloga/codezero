import type {ComparisonPresentation} from '../../../../lib/detroid/comparison-presentation';

/** Contract for data ALREADY authenticated and checked on the server.
 * The browser never receives raw compareSavedAttempts or free-text reasons. */
export type SavedComparison=ComparisonPresentation;
export type ComparisonView=
 | {kind:'loading'|'empty'|'error'|'denied'|'unavailable'}
 | {kind:'ready';source:'authorized_personal_comparison';comparison:SavedComparison};

export const COMPARISON_PAGE_SIZE=6;
export type ComparisonPage={
 page:number;pageCount:number;start:number;end:number;total:number;
 rows:SavedComparison['nodes'];
};
const object=(v:unknown):v is Record<string,unknown>=>
 v!==null&&typeof v==='object'&&!Array.isArray(v);
const ref=(v:unknown)=>object(v)&&typeof v.id==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(v.id)
 &&Number.isSafeInteger(v.revision)&&Number(v.revision)>=0;
const assistance=(v:unknown)=>object(v)&&Number.isSafeInteger(v.guided)&&Number(v.guided)>=0
 &&Number.isSafeInteger(v.independent)&&Number(v.independent)>=0;
const side=(v:unknown)=>v===null||(object(v)&&Number.isSafeInteger(v.sequence)&&Number(v.sequence)>0
 &&typeof v.choice==='string'&&typeof v.label==='string'
 &&Number.isFinite(v.confidenceDeclared)&&Number(v.confidenceDeclared)>=0
 &&Number(v.confidenceDeclared)<=100&&(v.assistance==='guided'||v.assistance==='independent')
 &&!Object.hasOwn(v,'reason')&&!Object.hasOwn(v,'requestId'));
const changed=(v:unknown)=>v===null||typeof v==='boolean';

/** Defense-in-depth on a redacted DTO, NOT an auth boundary.
 * A raw comparison always fails because its kind and fields differ. */
export function validComparison(value:unknown):value is SavedComparison{
 if(!object(value)||value.kind!=='saved_attempt_comparison_presentation'
   ||value.schemaVersion!==1||value.reasonTextIncluded!==false
   ||value.basis!=='same_scenario_version'||value.causalBasis!=='scenario_rule_replay'
   ||value.outcomesAreSimulated!==true||value.confidenceIsSelfReported!==true
   ||value.requiresReview!==true||value.grantsIndependentEvidence!==false
   ||typeof value.scenario!=='string'||!value.scenario.trim()
   ||!Number.isSafeInteger(value.version)||Number(value.version)<1
   ||!ref(value.left)||!ref(value.right)||(value.left as {id:string}).id===(value.right as {id:string}).id
   ||!Array.isArray(value.nodes)||value.nodes.length>1024
   ||!Array.isArray(value.metrics)||value.metrics.length>128||!object(value.assistance)
   ||!assistance(value.assistance.left)||!assistance(value.assistance.right)
   ||!object(value.summary))return false;
 const nodes=new Set<string>();
 for(const row of value.nodes){
  if(!object(row)||typeof row.node!=='string'||!row.node||nodes.has(row.node)
    ||typeof row.title!=='string'||!side(row.left)||!side(row.right)
    ||!['both','left_only','right_only'].includes(String(row.presence))
    ||!object(row.differences)||!object(row.consequences)
    ||!changed(row.differences.choiceChanged)||!changed(row.differences.assistanceChanged)
    ||!changed(row.differences.reasonChanged)||!Object.hasOwn(row.differences,'confidenceDelta')
    ||!Object.hasOwn(row.differences,'sequenceDelta')
    ||Object.hasOwn(row,'reason')||Object.hasOwn(row,'leftConsequences')
    ||Object.hasOwn(row,'rightConsequences'))return false;
  nodes.add(row.node);
  const presentLeft=row.left!==null,presentRight=row.right!==null;
  if((row.presence==='both')!==(presentLeft&&presentRight)||
     (row.presence==='left_only')!==(presentLeft&&!presentRight)||
     (row.presence==='right_only')!==(!presentLeft&&presentRight))return false;
  if(!presentLeft||!presentRight){
   if(row.differences.choiceChanged!==null||row.differences.assistanceChanged!==null||
     row.differences.reasonChanged!==null)return false;
  }else{
   if(row.differences.choiceChanged!==((row.left as {choice:string}).choice!==(row.right as {choice:string}).choice)||
      row.differences.assistanceChanged!==((row.left as {assistance:string}).assistance!==(row.right as {assistance:string}).assistance))return false;
  }
 }
 const metrics=new Set<string>();
 for(const row of value.metrics){
  if(!object(row)||typeof row.metric!=='string'||!row.metric||metrics.has(row.metric)
   ||!Number.isFinite(row.left)||!Number.isFinite(row.right)||!Number.isFinite(row.difference)
   ||Math.abs((Number(row.right)-Number(row.left))-Number(row.difference))>Math.max(1,Math.abs(Number(row.difference)))*1e-9)return false;
  metrics.add(row.metric);
 }
 const totals=value.summary;
 const shared=value.nodes.filter((r:{presence:string})=>r.presence==='both').length;
 const leftOnly=value.nodes.filter((r:{presence:string})=>r.presence==='left_only').length;
 const rightOnly=value.nodes.filter((r:{presence:string})=>r.presence==='right_only').length;
 if(totals.sharedNodes!==shared||totals.leftOnlyNodes!==leftOnly||totals.rightOnlyNodes!==rightOnly
   ||totals.changedChoices!==value.nodes.filter((r:{differences:{choiceChanged:boolean|null}})=>r.differences.choiceChanged===true).length
   ||totals.changedReasons!==value.nodes.filter((r:{differences:{reasonChanged:boolean|null}})=>r.differences.reasonChanged===true).length
   ||totals.changedAssistance!==value.nodes.filter((r:{differences:{assistanceChanged:boolean|null}})=>r.differences.assistanceChanged===true).length)return false;
 return true;
}
export function comparisonPage(rows:SavedComparison['nodes'],requestedPage:number):ComparisonPage{
 const total=rows.length,pageCount=Math.max(1,Math.ceil(total/COMPARISON_PAGE_SIZE));
 const page=Number.isFinite(requestedPage)?Math.max(0,Math.min(pageCount-1,Math.trunc(requestedPage))):0;
 const start=page*COMPARISON_PAGE_SIZE,end=Math.min(total,start+COMPARISON_PAGE_SIZE);
 return {page,pageCount,start,end,total,rows:rows.slice(start,end)};
}
