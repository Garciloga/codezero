import {reviewedLearningComparison} from './reviewed-learning-comparison.ts';
import {competencyProfile, type CompetencyEvidence, type JobProfile, type CompetencyKey} from './competency-matrix.ts';
import {goalProgress, type DevelopmentPlan} from './development-plan.ts';
import {assignedProgressSummary} from './home-dashboard.ts';

export type HomeAssignment = {user_id:string;activity_key:string;title:string;competency:string;created_at:string;due_at:string|null};
export type HomeResult = {user_id:string;activity_key:string;completed:boolean;score:number|null;observed_at:string};
export type HomeMember = {user_id:string;display_name:string;learning_position_key:string|null};
export type HomeFilters = {team?:string;program?:string;competency?:string;period?:string};
export type HomeInput = {
  organizationId:string|null;viewerId:string;mode:'self'|'team'|'company';now:string;
  members:HomeMember[];assignments:HomeAssignment[];results:HomeResult[];history:CompetencyEvidence[];
  profiles:JobProfile[];plans:DevelopmentPlan[];teams:{id:string;name:string}[];teamMembers:{team_id:string;user_id:string}[];
  errors:string[];
};
export function homeInsights(input:HomeInput, filters:HomeFilters={}) {
  const now=new Date(input.now), end=now.getTime();
  const days=filters.period==='30'?30:filters.period==='90'?90:null;
  const since=days===null?-Infinity:end-days*86400000;
  const inPeriod=(date:string)=>Number.isFinite(Date.parse(date))&&Date.parse(date)>=since&&Date.parse(date)<=end;
  const teams=input.teams.filter(t=>input.teamMembers.some(m=>m.team_id===t.id&&input.members.some(p=>p.user_id===m.user_id)));
  // These members MUST already be authorized by session RLS. Filters never grant access.
  const members=input.members.filter(p=>(input.mode!=='self'||p.user_id===input.viewerId)&&
    (!filters.team||input.teamMembers.some(t=>t.user_id===p.user_id&&t.team_id===filters.team))&&
    (!filters.program||p.learning_position_key===filters.program));
  const profileFor=(p:HomeMember)=>input.profiles.filter(x=>x.position_key===p.learning_position_key).sort((a,b)=>b.version-a.version)[0]??null;
  const rows=members.map(p=>{
    const history=input.history.filter(e=>e.user_id===p.user_id&&e.organization_id===input.organizationId&&e.review_source!=='self'&&Date.parse(e.observed_at)<=end);
    const summary=competencyProfile(history,profileFor(p),now);
    const competencies=summary.competencies.filter(c=>!filters.competency||c.key===filters.competency);
    // A level of zero caused by insufficient evidence is NOT a measured skill gap.
    const measured=competencies.filter(c=>c.count>=3);
    const strengths=measured.filter(c=>c.level>=3);
    const gaps=measured.filter(c=>c.expected!==null&&Number.isInteger(c.expected)&&c.expected>=0&&c.expected<=4&&c.level<c.expected);
    const tasks=input.assignments.filter(a=>a.user_id===p.user_id&&inPeriod(a.created_at)&&(!filters.competency||a.competency===filters.competency||competencies.some(c=>c.name===a.competency)));
    const resultByKey=new Map(input.results.filter(e=>e.user_id===p.user_id&&Date.parse(e.observed_at)<=end).map(e=>[e.activity_key,e]));
    const completed=tasks.filter(a=>resultByKey.get(a.activity_key)?.completed).length;
    const pending=tasks.filter(a=>!resultByKey.get(a.activity_key)?.completed).sort((a,b)=>(Date.parse(a.due_at??'')||Infinity)-(Date.parse(b.due_at??'')||Infinity)||a.title.localeCompare(b.title));
    const overdue=pending.filter(a=>a.due_at&&Date.parse(a.due_at)<end);
    const started=tasks.some(a=>resultByKey.has(a.activity_key));
    const progressError=input.errors.includes('assignments')||input.errors.includes('results');
    const plans=input.plans.filter(plan=>plan.user_id===p.user_id&&plan.organization_id===input.organizationId&&plan.state==='accepted'&&inPeriod(plan.created_at));
    const goals=plans.flatMap(plan=>plan.goals.filter(g=>!filters.competency||g.key===filters.competency).map(g=>({...g,...goalProgress(g,summary),due_at:plan.due_at,planId:plan.id})));
    const reasons=[...(!progressError&&overdue.length?[`${overdue.length} actividades vencidas`]:[]),...(!input.errors.includes('history')&&!input.errors.includes('profiles')?gaps.map(c=>`${c.name}: nivel ${c.level}/4, esperado ${c.expected}/4 (${c.count} evidencias)`):[])];
    const timeline=[2,1,0].map(offset=>{
      const cutoff=new Date(end-offset*30*86400000);
      const at=competencyProfile(history.filter(e=>Date.parse(e.observed_at)<=cutoff.getTime()),profileFor(p),cutoff);
      const valid=at.competencies.filter(c=>c.count>=3&&(!filters.competency||c.key===filters.competency));
      return {at:cutoff.toISOString(),level:valid.length?Math.round(valid.reduce((n,c)=>n+c.level,0)/valid.length*100)/100:null,count:valid.length};
    }).filter(point=>Date.parse(point.at)>=since);
    return {...p,comparison:reviewedLearningComparison(history,p.user_id,input.organizationId,end),competencies,strengths,gaps,tasks,pending,overdue,completed,started,goals,reasons,timeline,
      total:tasks.length,percent:progressError||!tasks.length?null:Math.round(completed/tasks.length*100),
      state:progressError?'error':!tasks.length?'unassigned':!started?'not_started':'measured',
      updatedAt:history.map(e=>e.observed_at).concat(input.results.filter(e=>e.user_id===p.user_id&&Date.parse(e.observed_at)<=end).map(e=>e.observed_at)).sort().at(-1)??null};
  });
  const total=rows.reduce((n,p)=>n+p.total,0),completed=rows.reduce((n,p)=>n+p.completed,0);
  const progress=assignedProgressSummary(rows);
  const groups=teams.map(team=>{
    const people=rows.filter(p=>input.teamMembers.some(m=>m.user_id===p.user_id&&m.team_id===team.id));
    const teamProgress=assignedProgressSummary(people);
    return {...team,people:people.length,assigned:teamProgress.assigned,measured:teamProgress.measured,percent:teamProgress.average,active:people.filter(p=>p.started).length,gaps:people.reduce((n,p)=>n+p.gaps.length,0)};
  });
  const scopedPeople=new Set(members.map(p=>p.user_id)),scopedTeams=new Set(teams.map(t=>t.id));
  return {rows,teams,groups,teamMemberships:input.teamMembers.filter(m=>scopedPeople.has(m.user_id)&&scopedTeams.has(m.team_id)),total,completed,assigned:progress.assigned,measured:progress.measured,
    percent:progress.average,
    goals:rows.flatMap(p=>p.goals),overdue:rows.reduce((n,p)=>n+p.overdue.length,0),
    period:days===null?'Todo el historial':`Últimos ${days} días`,since:days===null?null:new Date(since).toISOString(),
    errors:input.errors,readAt:input.now,organizationId:input.organizationId,
    programs:[...new Set(input.members.map(p=>p.learning_position_key).filter((x):x is string=>Boolean(x)))],
    competencyKeys:[...new Set(rows.flatMap(p=>p.competencies.map(c=>c.key)))] as CompetencyKey[]};
}
export type HomeInsights = ReturnType<typeof homeInsights>;
