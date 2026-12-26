/** Strict, privacy-preserving projection for the feature-gated 360-degree reviews.
 * Raw peer/upward reviews and reviewer identities are NEVER part of this view.
 * Employment actions require a human decision; nothing here implies suitability.
 */
export type PerfCycle={id:string;organization_id:string;name:string;ends_on:string;state:string};
export type PerfReview={id:string;organization_id:string;cycle_id:string;subject_id:string;kind:string;state:string};
export type PerfPlan={id:string;organization_id:string;subject_id:string;objective:string;state:string;created_at:string;due_on:string|null};
export type PerfKeyResult={id:string;organization_id:string;plan_id:string;description:string;start_value:number|string;current_value:number|string;target_value:number|string;unit:string};
export type PerfGap={competency_key:string;required_level:number|string;current_level:number|string|null;gap:number|string|null;peer_count:number|string;peer_score:number|string|null};
export type PerformanceDossier={
 status:'ready'|'unavailable';organizationId:string;subjectId:string;
 cycle:{id:string;name:string;state:string;endsOn:string}|null;
 review:{selfSubmitted:boolean;managerSubmitted:boolean}|null;
 plans:{id:string;objective:string;state:string;dueOn:string|null;results:number;achieved:number|null;progress:number|null}[]|null;
 gaps:{key:string;required:number;current:number|null;gap:number|null}[]|null;
 gapsIncomplete:boolean;
 /** Resultado global del ciclo (interno + externos ponderados). Solo agregados; null si no se publica o no hay acceso. */
 overall?:{internal:number|null;external:number|null;externalWeight:number;overall:number|null}|null;
};
const numeric=(x:unknown):number|null=>{
 if(typeof x!=='string'&&typeof x!=='number')return null;
 if(typeof x==='string'&&(!x.trim()||x.trim().length>30))return null;
 const n=Number(x);return Number.isFinite(n)?n:null;
};
export function keyResultProgress(row:PerfKeyResult):number|null{
 const from=numeric(row.start_value),to=numeric(row.target_value),current=numeric(row.current_value);
 if(from===null||to===null||current===null)return null;
 if(to===from)return current===to?100:0;
 const pct=(current-from)/(to-from)*100;
 return Math.round(Math.min(100,Math.max(0,pct)));
}
export function projectPerformanceDossier(input:{
 org:string;subjectId:string;cycles:readonly PerfCycle[];reviews:readonly PerfReview[]|null;
 plans:readonly PerfPlan[]|null;results:readonly PerfKeyResult[]|null;gaps:readonly PerfGap[]|null;
 gapsIncomplete:boolean;
}):PerformanceDossier{
 const {org,subjectId}=input;
 const cycles=input.cycles.filter(c=>c.organization_id===org&&['open','closed','draft'].includes(c.state))
  .sort((a,b)=>b.ends_on.localeCompare(a.ends_on)||a.id.localeCompare(b.id));
 const cycle=cycles.find(c=>c.state==='open')??cycles[0]??null;
 const authorizedReviews=input.reviews?.filter(r=>r.organization_id===org&&r.subject_id===subjectId&&
   r.state==='submitted'&&(r.kind==='self'||r.kind==='manager')&&(!cycle||r.cycle_id===cycle.id))??null;
 const planRows=input.plans?.filter(p=>p.organization_id===org&&p.subject_id===subjectId)
   .sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,6)??null;
 const authorizedIds=new Set(planRows?.map(p=>p.id)??[]);
 const results=input.results?.filter(r=>r.organization_id===org&&authorizedIds.has(r.plan_id))??null;
 const plans=planRows?.map(p=>{
  const krs=results?.filter(r=>r.plan_id===p.id)??[];
  const scores=krs.map(keyResultProgress);
  return {id:p.id,objective:p.objective,state:p.state,dueOn:p.due_on,
   results:results===null?0:krs.length,
   achieved:results===null||scores.some(v=>v===null)?null:scores.filter(v=>v===100).length,
   progress:results===null||scores.length===0||scores.some(v=>v===null)?null:
    Math.round(scores.reduce<number>((a,v)=>a+(v??0),0)/scores.length)};
 })??null;
 const gaps=input.gaps?.filter(r=>{
  const required=numeric(r.required_level);
  return typeof r.competency_key==='string'&&/^[a-z_]{2,40}$/.test(r.competency_key)&&
    required!==null&&required>=1&&required<=5;
 }).slice(0,12).map(r=>({
  key:r.competency_key,required:numeric(r.required_level)!,
  current:numeric(r.current_level),gap:numeric(r.gap)
 }))??null;
 return {status:'ready',organizationId:org,subjectId,
  cycle:cycle?{id:cycle.id,name:cycle.name,state:cycle.state,endsOn:cycle.ends_on}:null,
  review:authorizedReviews===null?null:{selfSubmitted:authorizedReviews.some(r=>r.kind==='self'),
    managerSubmitted:authorizedReviews.some(r=>r.kind==='manager')},
  plans,gaps,gapsIncomplete:input.gapsIncomplete};
}
