import type {PositionProgram} from './position-curriculum.ts';
import type {CompetencyEvidence} from './competency-matrix.ts';
import type {PublishedCourse} from './published-courses-server';
import {courseProgress} from './published-courses.ts';
export type DashboardSubmission={id:string;key:string|undefined;created_at:string};
/** Summaries include every measured skill; the model's top-three suggestions are not totals. */
export function dashboardCompetencySummary(rows:readonly {name:string;level:number;expected:number|null;count:number}[]|null){
 if(rows===null)return null;
 const measured=rows.filter(c=>c.count>=3&&Number.isInteger(c.level)&&c.level>=0&&c.level<=4);
 return {strengths:measured.filter(c=>c.level>=3).map(c=>({name:c.name,level:c.level})),gaps:measured.filter(c=>c.expected!==null&&Number.isInteger(c.expected)&&c.expected>=0&&c.expected<=4&&c.level<c.expected).map(c=>({name:c.name,level:c.level,expected:c.expected!}))};
}
export function learningDashboardSnapshot(program:PositionProgram|null,progress:{passed:ReadonlySet<number>;projects:ReadonlySet<number>}|null,submissions:readonly DashboardSubmission[],evidence:readonly CompetencyEvidence[],locale:string,org:string|null,now=Date.now()){
 if(!program||!progress)return null;
 const items=[...program.lessons,...program.exams,...program.projects],catalog=new Map(items.map(item=>[item.key,item]));
 const records=submissions.filter(s=>s.key&&catalog.has(s.key)&&Number.isFinite(Date.parse(s.created_at))&&Date.parse(s.created_at)<=now).slice().sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at)||b.id.localeCompare(a.id));
 const latest=new Map<string,DashboardSubmission>();for(const s of records)if(!latest.has(s.key!))latest.set(s.key!,s);
 const reviewed=new Set(evidence.filter(e=>e.organization_id===org&&['manager','admin'].includes(e.review_source)).map(e=>(e as {submission_id?:string}).submission_id));
 return {exams:{completed:program.exams.filter(e=>progress.passed.has(e.level)).length,total:program.exams.length},projects:{completed:program.projects.filter(p=>progress.projects.has(p.level)).length,total:program.projects.length,pending:program.projects.filter(p=>!progress.projects.has(p.level)&&latest.has(p.key)&&!reviewed.has(latest.get(p.key)!.id)).length},
  recent:records.slice(0,5).map(s=>{const item=catalog.get(s.key!)!;return {id:s.id,title:item.title[locale]??item.title.es,at:s.created_at,href:'/positions?'+new URLSearchParams({position:program.key,item:item.key,...(org?{organization_id:org}:{})}).toString()};})};
}
export type DashboardRead={version_id:string;module_index:number;lesson_index:number};
export function courseDashboardSnapshot(courses:readonly PublishedCourse[]|null,reads:readonly DashboardRead[]|null){
 if(courses===null||reads===null)return {status:'unavailable' as const,available:null,active:null,completed:null,courses:[]};
 const byVersion=new Map<string,{module:number;lesson:number}[]>();
 for(const r of reads){if(!byVersion.has(r.version_id))byVersion.set(r.version_id,[]);byVersion.get(r.version_id)!.push({module:r.module_index,lesson:r.lesson_index});}
 const rows=courses.map(course=>{const progress=courseProgress(course.content,byVersion.get(course.versionId)??[]);return {title:course.content.title,href:'/courses/'+encodeURIComponent(course.slug),...progress};});
 return {status:'ready' as const,available:rows.length,active:rows.filter(r=>r.read>0&&r.read<r.total).length,completed:rows.filter(r=>r.total>0&&r.read===r.total).length,courses:rows.filter(r=>r.read>0&&r.read<r.total).slice(0,5)};
}
export type DashboardLearning=ReturnType<typeof learningDashboardSnapshot>;
export type DashboardCourses=ReturnType<typeof courseDashboardSnapshot>;
