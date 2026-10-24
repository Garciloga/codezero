import type {PositionItem,PositionProgram} from './position-curriculum.ts';
import type {CourseContent} from './course-editorial.ts';
import {unmetPrerequisites} from './course-prerequisites.ts';
import type {CourseLessonRef} from './course-prerequisites.ts';
import {COMPETENCIES} from './competency-matrix.ts';

export type RouteNodeState='completed'|'in-progress'|'available'|'locked'|'pending-review'|'restricted'|'unknown';
export type RouteMapNode={id:string;title:string;kind:'lesson'|'exam'|'project';state:RouteNodeState;completed:boolean;href:string;requires:string[];competencies:string[]};
export type RouteMapGroup={id:string;title:string;nodes:RouteMapNode[]};
export type LearningRouteMap={title:string;basis:'assessment'|'reading';groups:RouteMapGroup[]};
export type PositionMapProgress={passed:ReadonlySet<number>;projects:ReadonlySet<number>;completed:ReadonlySet<string|undefined>;attempted:ReadonlySet<string|undefined>;pendingReview:ReadonlySet<string>;entitled:boolean};

/** Display gates mirror /positions. The submission RPC remains the authority. */
export function positionItemAvailability(item:PositionItem,program:PositionProgram,progress:PositionMapProgress){
 const entitled=item.type==='diagnostic'||progress.entitled;
 const previous=program.exams.find(e=>e.level===item.level-1);
 const requires: string[]=[];
 if(item.required&&item.level>1&&previous)requires.push(previous.key);
 if(item.type==='exam'){
  requires.push(...program.lessons.filter(l=>l.level===item.level).map(l=>l.key));
  requires.push(...program.projects.filter(p=>p.level===item.level).map(p=>p.key));
 }
 const satisfied=(key:string)=>{
  const exam=program.exams.find(e=>e.key===key);if(exam)return progress.passed.has(exam.level);
  const project=program.projects.find(p=>p.key===key);if(project)return progress.projects.has(project.level);
  return progress.completed.has(key);
 };
 const missing=requires.filter(key=>!satisfied(key));
 return {entitled,requires,missing,canSubmit:entitled&&missing.length===0};
}

/** Explicit projection: answer keys, drafts and individual evidence never enter the client map. */
export function positionRouteMap(program:PositionProgram,progress:PositionMapProgress,locale:string,org:string|null):LearningRouteMap{
 const href=(key:string)=>'/positions?'+new URLSearchParams({position:program.key,item:key,...(org?{organization_id:org}:{})}).toString();
 return {title:program.title,basis:'assessment',groups:program.levels.map(level=>({id:String(level.number),title:level.title[locale]??level.title.es,nodes:[...program.lessons.filter(a=>a.level===level.number),...program.projects.filter(a=>a.level===level.number),...program.exams.filter(a=>a.level===level.number)].map(item=>{
  const gate=positionItemAvailability(item,program,progress);
  const complete=item.type==='exam'?progress.passed.has(item.level):item.type==='project'?progress.projects.has(item.level):progress.completed.has(item.key);
  // A failed or merely submitted assessment is never a completed node.
  const state:RouteNodeState=!gate.entitled?'restricted':!gate.canSubmit?'locked':complete?'completed':item.type==='project'&&progress.pendingReview.has(item.key)?'pending-review':progress.attempted.has(item.key)?'in-progress':'available';
  return {id:item.key,title:item.title[locale]??item.title.es,kind:item.type as RouteMapNode['kind'],state,completed:complete,href:href(item.key),requires:gate.requires,competencies:item.source.competencies.map(key=>COMPETENCIES[key])};
 })}))};
}

/** A read marker is not a competency result. Respect the same transitive prerequisite rules as the API. */
export function publishedCourseRouteMap(content:CourseContent,slug:string,reads:readonly CourseLessonRef[]|null):LearningRouteMap{
 const key=(r:CourseLessonRef)=>`${r.module}:${r.lesson}`;
 const done=new Set(reads?.map(key)??[]);
 return {title:content.title,basis:'reading',groups:content.modules.map((module,mi)=>({id:String(mi),title:module.title,nodes:module.lessons.map((lesson,li)=>{
  const ref={module:mi,lesson:li};
  const missing=reads===null?[]:unmetPrerequisites(content,ref,reads);
  const complete=reads!==null&&missing.length===0&&done.has(key(ref));
  return {id:key(ref),title:lesson.title,kind:'lesson',state:reads===null?'unknown':missing.length?'locked':complete?'completed':'available',completed:complete,href:'/courses/'+encodeURIComponent(slug)+'?m='+mi+'&l='+li,requires:(content.prerequisites??[]).find(r=>key(r)===key(ref))?.requires.map(key)??[],competencies:[]};
 })}))};
}
