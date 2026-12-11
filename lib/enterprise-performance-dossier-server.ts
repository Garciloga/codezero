import 'server-only';
import type {organizationView} from './organization-server';
import {workspaceEnabled} from './workspace-sandbox';
import {projectPerformanceDossier,type PerformanceDossier,type PerfCycle,type PerfReview,type PerfPlan,type PerfKeyResult,type PerfGap} from './enterprise-performance-dossier';
type Session=NonNullable<Awaited<ReturnType<typeof organizationView>>>;
/** Feature-gated readback. Depends on PR #533's SQL; no client/tenant bypass.
 * Call ONLY after the existing PersonPage authorization guard.
 * Deliberately NEVER query raw peer reviews, review comments or reviewer IDs.
 */
export async function loadEnterprisePerformanceDossier(
 session:Session,org:string,subjectId:string
):Promise<PerformanceDossier|null>{
 if(process.env.GARCILOGA_PERFORMANCE_REVIEWS!=='1'||!workspaceEnabled())return null;
 if(session.organization.id!==org||!session.people.some(p=>p.user_id===subjectId&&p.active)||
    !['owner','admin','manager','supervisor'].includes(session.own.role))return null;
 const db=session.supabase;
 const [cycles,plans]=await Promise.allSettled([
  db.from('perf_review_cycles').select('id,organization_id,name,ends_on,state')
   .eq('organization_id',org).order('ends_on',{ascending:false}).limit(20),
  db.from('perf_development_plans')
   .select('id,organization_id,subject_id,objective,state,created_at,due_on')
   .eq('organization_id',org).eq('subject_id',subjectId).order('created_at',{ascending:false}).limit(6)
 ]);
 if(cycles.status==='rejected'||cycles.value.error)return null; // Schema absent, denied or unavailable.
 const cycleRows=(cycles.value.data??[]) as PerfCycle[];
 const current=[...cycleRows].sort((a,b)=>b.ends_on.localeCompare(a.ends_on))
   .find(c=>c.state==='open'&&c.organization_id===org)
   ??cycleRows.find(c=>c.organization_id===org)??null;
 const reviews=current?await db.from('perf_reviews')
  .select('id,organization_id,cycle_id,subject_id,kind,state')
  .eq('organization_id',org).eq('subject_id',subjectId).eq('cycle_id',current.id)
  .eq('state','submitted').in('kind',['self','manager']).limit(4):null;
 const planRows=plans.status==='fulfilled'&&!plans.value.error?(plans.value.data??[]) as PerfPlan[]:null;
 const ids=planRows?.filter(p=>p.organization_id===org&&p.subject_id===subjectId).map(p=>p.id)??[];
 const results=planRows===null?null:ids.length?await db.from('perf_plan_key_results')
  .select('id,organization_id,plan_id,description,start_value,current_value,target_value,unit')
  .eq('organization_id',org).in('plan_id',ids).limit(50):null;
 // This RPC aggregates peer/upward reviews with minimum cohort size. It does not return reviewer identities.
 const gap=current?await db.rpc('perf_skills_gap',{p_cycle:current.id,p_subject:subjectId}):null;
 // Global: interno + externos con el peso del ciclo; la RPC aplica mínimos de 3 respuestas y el cierre en 360°.
 const overallRes=current?await db.rpc('perf_subject_overall',{p_cycle:current.id,p_subject:subjectId}):null;
 const o=overallRes&&!overallRes.error?overallRes.data as {internal:number|null;external:number|null;externalWeight:number;overall:number|null;released:boolean}|null:null;
 const dossier=projectPerformanceDossier({
  org,subjectId,cycles:cycleRows,
  reviews:!current?[]:reviews&&!reviews.error?(reviews.data??[]) as PerfReview[]:null,
  plans:planRows,
  results:planRows===null?null:!ids.length?[]:results&&!results.error?(results.data??[]) as PerfKeyResult[]:null,
  gaps:!current?[]:gap&&!gap.error?(gap.data??[]) as PerfGap[]:null,
  gapsIncomplete:Boolean(gap?.error),
 });
 return {...dossier,overall:o&&o.released?{internal:o.internal,external:o.external,externalWeight:o.externalWeight,overall:o.overall}:null};
}
