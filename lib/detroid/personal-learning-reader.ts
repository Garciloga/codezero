import {createHash} from 'node:crypto';
import {readTrainingPerson} from '../role-training-reader.ts';
import {readWorkspacePages} from '../workspace-pages.ts';
import {TRAINING_ACTIVITIES,ROLE_TRAINING_VERSION,type TrainingActivity} from '../role-training-content.ts';
import {PROFESSIONAL_ACTIVITIES} from '../professional-route-content.ts';
import {publishedWeeklyCases} from '../weekly-cases.ts';
import {hasCustomerSuccessCourse} from '../customer-success-course.ts';
import {diagnoseCompetencyCoverage} from './competency-coverage.ts';
import {competencyEvolution} from './competency-evolution.ts';
import {planAdaptiveAcademy} from './adaptive-learning-pipeline.ts';
import type {AuthorizedLearningCatalog,LearningCatalogItem} from './learning-recommendations.ts';
import type {AdaptiveActivityEvent} from './adaptive-academy.ts';

type Session=Parameters<typeof readTrainingPerson>[0];
type CatalogRow={id:number;content_key:string;route_key:string;kind:string;competencies:string[];version:string;active:boolean};
type SubmissionRow={id:string;user_id:string;organization_id:string|null;activity_id:number;created_at:string};
const fingerprint=(value:unknown)=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const time=(value:string)=>{const n=Date.parse(value);if(!Number.isFinite(n))throw Error('ACADEMY_DATA_UNAVAILABLE');return n;};
/** One personal, JWT/RLS-backed read. The existing D/E selectors, canonical
 * rubric and evolution engine remain the only calculators. No new history,
 * enrollments, certificates, client scores or privileged database client.
 */
export async function readPersonalPrismaLearning(session:Session,input:{
 authorize:()=>Promise<boolean>;now?:Date;
}){
 const now=input.now??new Date(),userId=session.user.id,at=now.toISOString();
 if(session.profile.status!=='active'||!await input.authorize())throw Error('FORBIDDEN');
 const memberships=async()=>{
  const result=await readWorkspacePages<{role:string;learning_position_key:string|null}>((a,b)=>session.supabase
   .from('organization_memberships').select('role,learning_position_key').eq('user_id',userId).eq('active',true).order('organization_id').range(a,b));
  if(result.error||!result.data)throw Error('ACADEMY_DATA_UNAVAILABLE');
  if(result.data.some(m=>!['owner','admin','manager','supervisor','learner'].includes(m.role)||
   !(m.learning_position_key===null||typeof m.learning_position_key==='string')))throw Error('ACADEMY_DATA_UNAVAILABLE');
  return result.data.some(m=>m.role==='learner'||!!m.learning_position_key);
 };
 // Match the legacy role-training write guard. Never recommend its generic
 // route to employees who must use their organization's assigned position.
 const positionOnly=await memberships();
 const person=await readTrainingPerson(session,userId,null,now);
 if(!person)throw Error('NOT_FOUND');
 const coverage=diagnoseCompetencyCoverage(person.competencyView,[],{userId,organizationId:null,canRead:true});
 const from=new Date(Date.UTC(now.getUTCFullYear(),now.getUTCMonth()-5,1)).toISOString().slice(0,7);
 const evolution=competencyEvolution({scope:{userId,organizationId:null},evidence:person.evidence,profile:person.profile,fromMonth:from,toMonth:at.slice(0,7),now});
 let academy:null|ReturnType<typeof planAdaptiveAcademy>=null;
 let links:{activityId:string;href:string}[]=[];
 if(!positionOnly){
  const [registered,submitted]=await Promise.all([
   readWorkspacePages<CatalogRow>((a,b)=>session.supabase.from('learning_activity_catalog')
    .select('id,content_key,route_key,kind,competencies,version,active').eq('active',true).order('id').range(a,b)),
   readWorkspacePages<SubmissionRow>((a,b)=>session.supabase.from('learning_practice_submissions')
    .select('id,user_id,organization_id,activity_id,created_at').eq('user_id',userId).is('organization_id',null)
    .order('created_at').order('id').range(a,b)),
  ]);
  if(registered.error||!registered.data||submitted.error||!submitted.data)throw Error('ACADEMY_DATA_UNAVAILABLE');
  const codeActivities:TrainingActivity[]=[...TRAINING_ACTIVITIES,...PROFESSIONAL_ACTIVITIES,...publishedWeeklyCases(now)];
  const known=new Map(codeActivities.map(a=>[a.key,a])),allowed=new Map<number,TrainingActivity>();
  const premium=hasCustomerSuccessCourse(session.profile);
  for(const row of registered.data){
   const activity=known.get(row.content_key);
   // Unknown, changed-version and unpublished records are NOT permissions.
   if(!activity||row.version!==ROLE_TRAINING_VERSION||row.active!==true||(!premium&&activity.route!=='common'))continue;
   if(!Number.isSafeInteger(row.id)||row.id<1||row.kind!==activity.kind||row.route_key!==activity.route||
    !Array.isArray(row.competencies)||JSON.stringify([...row.competencies].sort())!==JSON.stringify([...activity.competencies].sort()))throw Error('ACADEMY_CATALOG_MISMATCH');
   allowed.set(row.id,activity);
  }
  const events:AdaptiveActivityEvent[]=[],completed=new Set<string>();
  for(const row of submitted.data){
   if(row.user_id!==userId||row.organization_id!==null||time(row.created_at)>now.getTime())throw Error('ACADEMY_DATA_UNAVAILABLE');
   const activity=allowed.get(row.activity_id);if(!activity)continue;
   const evidence=person.evidence.filter(e=>e.submission_id===row.id&&e.activity_key===activity.key);
   const reviewed=evidence.filter(e=>e.review_source==='manager'||e.review_source==='admin');
   const automatic=activity.kind==='exercise'&&evidence.some(e=>e.review_source==='auto');
   const done=reviewed.length>0||automatic;
   if(done)completed.add(activity.key);
   const changedAt=new Date(Math.max(time(row.created_at),...reviewed.map(e=>time(e.observed_at)))).toISOString();
   // Each persisted submission is one immutable event. No draft, written answer
   // or self-assessed score is queried. Review never implies ability to revise.
   events.push({subjectUserId:userId,organizationId:null,activityId:activity.key,publishedVersion:1,
    revision:1,changedAt,state:reviewed.length?'reviewed':automatic?'completed':'submitted',canRevise:false});
  }
  // Several genuine attempts may exist for one activity; select its most recent
  // submission deterministically. Do not invent a resumption record.
  const latest=new Map<string,AdaptiveActivityEvent>();
  for(const event of events){const prior=latest.get(event.activityId);if(!prior||event.changedAt>=prior.changedAt)latest.set(event.activityId,event);}
  const items:LearningCatalogItem[]=[...allowed.values()].map(activity=>{
   const canStart=!activity.reevaluationOf||person.evidence.some(e=>e.activity_key===activity.reevaluationOf&&
    ['manager','admin'].includes(e.review_source)&&e.assistance==='independent'&&!e.critical_errors.length&&now.getTime()-time(e.observed_at)>=30*86400000);
   return {id:activity.key,title:activity.title,source:'role_training',kind:'practice',version:1,competencies:activity.competencies,
    prerequisiteIds:activity.reevaluationOf?[activity.reevaluationOf]:[],publication:'published',featureEnabled:true,
    availableFrom:null,availableUntil:null,access:{subjectUserId:userId,organizationId:null,canView:true,canStart,enrollment:'not_required',entitlementActive:true}};
  });
  const catalog:AuthorizedLearningCatalog={subjectUserId:userId,organizationId:null,revision:'cat_'+fingerprint(items),checkedAt:at,complete:true,items,completedItemIds:[...completed].sort()};
  const history={subjectUserId:userId,organizationId:null,revision:'hist_'+fingerprint([...latest.values()]),checkedAt:at,complete:true as const,events:[...latest.values()]};
  academy=planAdaptiveAcademy({scope:{subjectUserId:userId,organizationId:null,canRecommend:true},coverage,catalog,history,goals:[],now,maxNext:3});
  links=academy.nextSteps.map(step=>{
   const activity=known.get(step.activityId)!;
   return {activityId:step.activityId,href:'/role-training?'+new URLSearchParams({route:activity.route==='common'?'customer_success':activity.route,activity:activity.key})};
  });
 }
 if(await memberships()!==positionOnly||!await input.authorize())throw Error('FORBIDDEN');
 return {coverage,evolution,academy,links,positionOnly};
}
