/**
 * B3 · Academia adaptativa (E2). Deterministic, explainable recommender: same input → same output.
 * Pure contract; the server adapter must supply only records authorized for the active context.
 * A recommendation is a proposal, never an assignment, a level, a certificate or a performance label.
 * Missing evidence means "unknown", never deficiency. The AI tutor is not a dependency.
 */
import {COMPETENCIES,type CompetencyKey} from './competency-matrix.ts';
import type {competencyProfile} from './competency-matrix.ts';
import type {competencySignals} from './detroid/progress.ts';

export type ActivityKind='course'|'detroid_case'|'practice'|'deliverable';
/** Editorial link: which competencies an activity can produce evidence for, and under which rubric. */
export type ActivityLink={activityKey:string;kind:ActivityKind;competencies:CompetencyKey[];rubricVersion:number;caseId?:string};
/** Live catalog row resolved by the server: publication, plan, authorization and locale are checked there. */
export type CatalogActivity={activityKey:string;title:string;href:string;state:'published'|'draft'|'in_review'|'archived'|'disabled';entitled:boolean;authorized:boolean;locales:string[]};
export type Goal={key:CompetencyKey;target:number;source:'personal'|'organization';planId:string;activity?:string};
export type RecommendationInput={
 profile:ReturnType<typeof competencyProfile>;
 detroid?:ReturnType<typeof competencySignals>;
 links:readonly ActivityLink[];catalog:readonly CatalogActivity[];
 goals?:readonly Goal[];completed?:readonly string[];inProgress?:readonly string[];
 /** activityKey|competency pairs the person dismissed or postponed until a date. */
 dismissed?:readonly {activityKey:string;competency:CompetencyKey;until:string|null}[];
 locale:string;now:string;
};
export type ReasonCode='accepted_plan_action'|'insufficient_evidence'|'observed_gap'|'critical_error'|'detroid_needs_practice'|'review_pending'|'reinforcement_due'|'transfer_to_new_case'|'personal_goal'|'organization_goal';
export type Recommendation={
 id:string;priority:number;targetCompetency:CompetencyKey;reasonCodes:ReasonCode[];
 activity:{key:string;kind:ActivityKind;title:string;href:string;rubricVersion:number;caseId:string|null};
 evidenceRefs:string[];objective:{level:number;source:'role_profile'|'personal'|'organization'|'evidence'};
 closure:{minLevel:number;reviewed:true;differentCaseFrom:string[];after:string};
 uncertainty:'low'|'medium'|'insufficient';requiresReview:boolean;state:'proposed';
};
const MAX=3,DAY=86400000,STALE=180*DAY;
const RANK:Record<ReasonCode,number>={accepted_plan_action:0,critical_error:1,insufficient_evidence:2,observed_gap:3,detroid_needs_practice:4,organization_goal:5,personal_goal:6,reinforcement_due:7,review_pending:8,transfer_to_new_case:9};
const hash=(s:string)=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);};
const keys=Object.keys(COMPETENCIES) as CompetencyKey[];

/** Only published, entitled, authorized and translated activities may ever be proposed. */
export function eligibleActivities(links:readonly ActivityLink[],catalog:readonly CatalogActivity[],locale:string){
 const live=new Map(catalog.filter(a=>a.state==='published'&&a.entitled&&a.authorized&&a.locales.includes(locale)&&/^\/(?!\/)/.test(a.href)).map(a=>[a.activityKey,a]));
 return links.filter(l=>live.has(l.activityKey)&&l.competencies.length>0&&l.competencies.every(k=>k in COMPETENCIES)&&Number.isInteger(l.rubricVersion)&&l.rubricVersion>=1).map(l=>({link:l,activity:live.get(l.activityKey)!}));
}

export function recommend(input:RecommendationInput):Recommendation[]{
 const now=Date.parse(input.now);if(!Number.isFinite(now))throw Error('INVALID_DATE');
 const completed=new Set(input.completed??[]),active=new Set(input.inProgress??[]);
 const muted=new Set((input.dismissed??[]).filter(d=>d.until===null||Date.parse(d.until)>now).map(d=>d.activityKey+'|'+d.competency));
 const pool=eligibleActivities(input.links,input.catalog,input.locale);
 const byKey=new Map(input.profile.competencies.map(c=>[c.key as CompetencyKey,c]));
 const detroid=new Map((input.detroid??[]).map(s=>[s.competency,s]));
 const goals=new Map<CompetencyKey,Goal>();
 for(const g of [...(input.goals??[])].sort((a,b)=>a.source===b.source?a.planId.localeCompare(b.planId):a.source==='organization'?-1:1))if(g.key in COMPETENCIES&&!goals.has(g.key))goals.set(g.key,g);
 const candidates:{reasons:ReasonCode[];key:CompetencyKey;objective:Recommendation['objective'];refs:string[];usedCases:string[];uncertainty:Recommendation['uncertainty'];preferred?:string}[]=[];
 for(const key of keys){
  const c=byKey.get(key);if(!c)continue;
  const reasons:ReasonCode[]=[],signal=detroid.get(key),goal=goals.get(key);
  const latest=c.evidence.reduce((m,e)=>Math.max(m,Date.parse(e.observed_at)||0),0);
  const target=Math.max(c.expected??0,goal?.target??0);
  if(goal?.activity&&!completed.has(goal.activity))reasons.push('accepted_plan_action');
  if(c.criticalErrors.length)reasons.push('critical_error');
  if(c.count<3)reasons.push('insufficient_evidence');
  else if(target>0&&c.level<target)reasons.push('observed_gap');
  if(signal?.status==='needs_practice')reasons.push('detroid_needs_practice');
  if(signal&&signal.pending>0)reasons.push('review_pending');
  if(goal)reasons.push(goal.source==='organization'?'organization_goal':'personal_goal');
  if(c.count>=3&&latest&&now-latest>STALE)reasons.push('reinforcement_due');
  if(c.count>=3&&target>0&&c.level>=target&&!reasons.length)reasons.push('transfer_to_new_case');
  // Only goals, gaps or missing evidence that matter for this context produce proposals.
  if(!reasons.length||(reasons.length===1&&reasons[0]==='insufficient_evidence'&&!target&&!signal))continue;
  if(reasons.every(r=>r==='review_pending'))continue; // waiting on a human reviewer, not on the learner
  // Reviewed Detroid evidence reaches the canonical history with independent_key = caseId (B2 adapter).
  const usedCases=[...new Set(c.evidence.map(e=>e.independent_key))].sort();
  candidates.push({reasons:[...reasons].sort((a,b)=>RANK[a]-RANK[b]),key,refs:[...c.evidence.map(e=>e.id),...(signal?.evidenceIds??[])].slice(0,10),usedCases,
   objective:{level:Math.max(1,Math.min(4,reasons.includes('transfer_to_new_case')?c.level:target||1)),source:goal?goal.source:c.expected?'role_profile':'evidence'},
   uncertainty:c.count<3?'insufficient':c.count<5?'medium':'low',preferred:reasons.includes('accepted_plan_action')?goal!.activity:undefined});
 }
 candidates.sort((a,b)=>RANK[a.reasons[0]]-RANK[b.reasons[0]]||b.reasons.length-a.reasons.length||a.key.localeCompare(b.key));
 const out:Recommendation[]=[],usedActivities=new Set<string>();
 for(const cand of candidates){
  if(out.length>=MAX)break;
  const options=pool.filter(p=>p.link.competencies.includes(cand.key)&&!usedActivities.has(p.link.activityKey)&&!muted.has(p.link.activityKey+'|'+cand.key)
   &&!(completed.has(p.link.activityKey)&&p.link.kind!=='detroid_case')
   // Reevaluation must happen in a different case: never reuse an independent case already counted.
   &&!(p.link.caseId&&cand.usedCases.includes(p.link.caseId)));
  const order=(kind:ActivityKind)=>cand.reasons[0]==='transfer_to_new_case'||cand.reasons[0]==='reinforcement_due'?['detroid_case','deliverable','practice','course'].indexOf(kind):['course','practice','detroid_case','deliverable'].indexOf(kind);
  options.sort((a,b)=>Number(b.link.activityKey===cand.preferred)-Number(a.link.activityKey===cand.preferred)||Number(active.has(b.link.activityKey))-Number(active.has(a.link.activityKey))||order(a.link.kind)-order(b.link.kind)||a.link.competencies.length-b.link.competencies.length||a.link.activityKey.localeCompare(b.link.activityKey));
  const pick=options[0];if(!pick)continue; // no real activity → no proposal, never a broken link
  usedActivities.add(pick.link.activityKey);
  const requiresReview=pick.link.kind!=='course';
  out.push({id:'rec_'+hash([cand.key,pick.link.activityKey,pick.link.rubricVersion,cand.reasons.join(','),cand.refs.join(',')].join('|')),priority:out.length+1,targetCompetency:cand.key,reasonCodes:cand.reasons,
   activity:{key:pick.link.activityKey,kind:pick.link.kind,title:pick.activity.title,href:pick.activity.href,rubricVersion:pick.link.rubricVersion,caseId:pick.link.caseId??null},
   evidenceRefs:cand.refs,objective:cand.objective,
   closure:{minLevel:cand.objective.level,reviewed:true,differentCaseFrom:cand.usedCases,after:input.now},
   uncertainty:cand.uncertainty,requiresReview,state:'proposed'});
 }
 return out;
}

export type ClosureEvidence={id:string;competency:string;independentKey:string;level:number;reviewed:boolean;observedAt:string};
/** Closes only with new reviewed evidence, in a different case, after the proposal, at the objective level.
 * Reading a course alone never closes a recommendation. */
export function closureStatus(rec:Recommendation,evidence:readonly ClosureEvidence[]){
 const after=Date.parse(rec.closure.after);
 const fresh=evidence.filter(e=>e.competency===rec.targetCompetency&&Date.parse(e.observedAt)>after&&!rec.closure.differentCaseFrom.includes(e.independentKey));
 const met=fresh.filter(e=>e.reviewed&&e.level>=rec.closure.minLevel).sort((a,b)=>a.observedAt.localeCompare(b.observedAt)||a.id.localeCompare(b.id));
 if(met.length)return {state:'closed' as const,evidenceId:met[0].id};
 if(fresh.some(e=>!e.reviewed))return {state:'review_pending' as const,evidenceId:null};
 if(fresh.some(e=>e.reviewed))return {state:'reinforce' as const,evidenceId:null};
 return {state:'open' as const,evidenceId:null};
}

/** Editorial links for activities that exist in code today. caseId equals the independent_key the shared review
 * writes (the catalog content_key), so a reviewed case is never offered again for reevaluation.
 * renewal-scope has no academic activity yet: it can be recommended for practice, not reviewed. */
export const DETROID_ACTIVITY_LINKS:ActivityLink[]=[
 {activityKey:'detroid:account-in-risk:v1',kind:'detroid_case',competencies:['diagnosis','communication','planning'],rubricVersion:1,caseId:'detroid-cs-am-renewal-adoption'},
 {activityKey:'detroid:renewal-scope:v1',kind:'detroid_case',competencies:['planning','communication','negotiation'],rubricVersion:1,caseId:'detroid:renewal-scope'},
];

export type CourseSource={courseId:string;slug:string;versionId:string;version:number;title:string;lessons:number};
export type AssignmentSource={course_id:string;competency:string;organization_id:string;revoked_at:string|null};
export type ReadSource={version_id:string;module_index:number;lesson_index:number};
export type PlanSource={id:string;organization_id:string;user_id:string;state:string;goals:unknown};
/** Pure assembler for the server adapter. Course→competency links come only from live, unrevoked
 * assignments made in the active organization: that is the reviewed editorial decision we have today. */
export function assembleSources(input:{userId:string;organizationId:string|null;courses:readonly CourseSource[];assignments:readonly AssignmentSource[];reads:readonly ReadSource[];plans:readonly PlanSource[];detroid:boolean}){
 const links:ActivityLink[]=[],catalog:CatalogActivity[]=[],completed:string[]=[],inProgress:string[]=[];
 const byCourse=new Map(input.courses.map(c=>[c.courseId,c]));
 const competenciesByCourse=new Map<string,Set<CompetencyKey>>();
 for(const a of input.assignments){
  if(!input.organizationId||a.organization_id!==input.organizationId||a.revoked_at||!byCourse.has(a.course_id)||!(a.competency in COMPETENCIES))continue;
  if(!competenciesByCourse.has(a.course_id))competenciesByCourse.set(a.course_id,new Set());
  competenciesByCourse.get(a.course_id)!.add(a.competency as CompetencyKey);
 }
 for(const [id,set] of [...competenciesByCourse].sort((a,b)=>a[0].localeCompare(b[0]))){
  const c=byCourse.get(id)!,key='course:'+c.slug+':v'+c.version;
  links.push({activityKey:key,kind:'course',competencies:[...set].sort(),rubricVersion:c.version});
  // Published course content has no locale field; editorial source language is Spanish.
  catalog.push({activityKey:key,title:c.title,href:'/courses/'+encodeURIComponent(c.slug),state:'published',entitled:true,authorized:true,locales:['es']});
  const read=new Set(input.reads.filter(r=>r.version_id===c.versionId).map(r=>r.module_index+':'+r.lesson_index)).size;
  if(c.lessons>0&&read>=c.lessons)completed.push(key);else if(read>0)inProgress.push(key);
 }
 // Both CS→AM cases can be started from /detroid; titles stay Spanish here and are localized by the page.
 if(input.detroid){const titles:Record<string,string>={'detroid:account-in-risk:v1':'Una cuenta en riesgo','detroid:renewal-scope:v1':'Una renovación con baja adopción'};
  for(const l of DETROID_ACTIVITY_LINKS){links.push(l);catalog.push({activityKey:l.activityKey,title:titles[l.activityKey],href:input.organizationId?'/detroid?organization_id='+encodeURIComponent(input.organizationId):'/detroid',state:'published',entitled:true,authorized:true,locales:['es','en','pt','fr']});}}
 const goals:Goal[]=[];
 for(const p of [...input.plans].sort((a,b)=>a.id.localeCompare(b.id))){
  if(p.user_id!==input.userId||p.organization_id!==input.organizationId||p.state!=='accepted'||!Array.isArray(p.goals))continue;
  for(const g of p.goals as {key?:unknown;target?:unknown;activity?:unknown}[]){
   if(!g||typeof g.key!=='string'||!(g.key in COMPETENCIES)||!Number.isInteger(g.target)||Number(g.target)<1||Number(g.target)>4)continue;
   // Plan activity is free text (≤120 chars); it only names a recommendation when it matches a live activity key.
   const activity=typeof g.activity==='string'&&catalog.some(c=>c.activityKey===g.activity)?g.activity:undefined;
   goals.push({key:g.key as CompetencyKey,target:Number(g.target),source:'organization',planId:p.id,activity});
  }
 }
 return {links,catalog,completed,inProgress,goals};
}

export type FeedbackRow={recommendation_id?:string;activity_key:string;competency:string;action:'dismissed'|'postponed'|'restored';until:string|null;created_at:string;id:number};
/** Latest event per activity|competency wins; restored or expired postponements are not muted. */
export function activeFeedback(rows:readonly FeedbackRow[],now:string){
 const latest=new Map<string,FeedbackRow>();
 for(const r of [...rows].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id-b.id))latest.set(r.activity_key+'|'+r.competency,r);
 return [...latest.values()].filter(r=>r.competency in COMPETENCIES&&(r.action==='dismissed'||(r.action==='postponed'&&r.until!==null&&Date.parse(r.until)>Date.parse(now))))
  .map(r=>({activityKey:r.activity_key,competency:r.competency as CompetencyKey,until:r.action==='dismissed'?null:r.until,recommendationId:r.recommendation_id??null}));
}
/** Hidden items the person can restore; only activities still live in the catalog are listed. */
export function hiddenView(muted:ReturnType<typeof activeFeedback>,catalog:readonly CatalogActivity[]){
 const live=new Map(catalog.filter(a=>a.state==='published'&&a.entitled&&a.authorized).map(a=>[a.activityKey,a]));
 return muted.filter(m=>live.has(m.activityKey)&&m.recommendationId).sort((a,b)=>a.activityKey.localeCompare(b.activityKey)||a.competency.localeCompare(b.competency)).slice(0,10)
  .map(m=>({activityKey:m.activityKey,competency:m.competency,title:live.get(m.activityKey)!.title,until:m.until,recommendationId:m.recommendationId!}));
}

const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Strict form contract for /api/learning-recommendations; postponement is fixed at 7 days server-side. */
export function parseFeedbackForm(f:Record<string,unknown>,now:Date){
 const s=(k:string)=>typeof f[k]==='string'?f[k] as string:'';
 const action=s('action'),org=s('organization_id');
 if(!UUID.test(s('request_id'))||!/^rec_[0-9a-z]{1,13}$/.test(s('recommendation_id'))||!/^[a-z0-9:_-]{3,140}$/.test(s('activity_key'))||!(s('competency') in COMPETENCIES)||!['dismissed','postponed','restored'].includes(action)||(org&&!UUID.test(org)))return null;
 return {request_id:s('request_id'),recommendation_id:s('recommendation_id'),activity_key:s('activity_key'),competency:s('competency') as CompetencyKey,action:action as FeedbackRow['action'],organization_id:org||null,until:action==='postponed'?new Date(now.getTime()+7*DAY).toISOString():null};
}
