import type {CourseContent} from './course-editorial.ts';
export type CourseLessonRef={module:number;lesson:number};
export type CoursePrerequisite=CourseLessonRef & {requires:CourseLessonRef[]};
const key=(r:CourseLessonRef)=>`${r.module}:${r.lesson}`;
const before=(a:CourseLessonRef,b:CourseLessonRef)=>a.module<b.module||(a.module===b.module&&a.lesson<b.lesson);
/** Same-version, earlier lessons only: forward references and cycles are impossible. */
export function parsePrerequisites(raw:unknown,modules:CourseContent['modules']):CoursePrerequisite[]|null{
 if(!Array.isArray(raw)||raw.length>600)return null;
 const seen=new Set<string>(),out:CoursePrerequisite[]=[];
 const ref=(v:unknown):CourseLessonRef|null=>{
  if(!v||typeof v!=='object')return null;
  const r=v as CourseLessonRef;
  return Number.isInteger(r.module)&&Number.isInteger(r.lesson)&&r.module>=0&&r.lesson>=0&&Boolean(modules[r.module]?.lessons[r.lesson])?{module:r.module,lesson:r.lesson}:null;
 };
 for(const item of raw){
  const target=ref(item);if(!target||seen.has(key(target)))return null;
  const list=(item as CoursePrerequisite).requires;
  if(!Array.isArray(list)||!list.length||list.length>20)return null;
  const dependencies:CourseLessonRef[]=[],duplicates=new Set<string>();
  for(const value of list){const r=ref(value);if(!r||!before(r,target)||duplicates.has(key(r)))return null;duplicates.add(key(r));dependencies.push(r);}
  seen.add(key(target));out.push({...target,requires:dependencies});
 }
 return out;
}
/** Editor syntax uses one-based module.lesson references, one rule per line. */
export function prerequisitesFromForm(value:unknown):CoursePrerequisite[]|null{
 if(typeof value!=='string'||value.length>30000)return null;
 if(!value.trim())return [];
 const ref=(text:string):CourseLessonRef|null=>{
  const m=/^([1-9][0-9]?)\.([1-9][0-9]?)$/.exec(text.trim());
  return m?{module:Number(m[1])-1,lesson:Number(m[2])-1}:null;
 };
 const rules:CoursePrerequisite[]=[];
 for(const line of value.trim().split(/\r?\n/)){
  if(!line.trim())continue;
  const parts=line.split('<-');if(parts.length!==2)return null;
  const target=ref(parts[0]),requires=parts[1].split(',').map(ref);
  if(!target||requires.some(r=>!r))return null;
  rules.push({...target,requires:requires as CourseLessonRef[]});
 }
 return rules;
}
export function prerequisitesToForm(rules:CoursePrerequisite[]=[]){
 const label=(r:CourseLessonRef)=>`${r.module+1}.${r.lesson+1}`;
 return rules.map(r=>`${label(r)} <- ${r.requires.map(label).join(', ')}`).join('\n');
}
/** Include every ancestor: unreading an early lesson also locks descendants with stale reads. */
export function unmetPrerequisites(content:CourseContent,target:CourseLessonRef,reads:readonly CourseLessonRef[]):CourseLessonRef[]{
 const rules=new Map((content.prerequisites??[]).map(r=>[key(r),r.requires]));
 const read=new Set(reads.map(key)),visited=new Map<string,CourseLessonRef>();
 const visit=(r:CourseLessonRef)=>{for(const dependency of rules.get(key(r))??[]){if(visited.has(key(dependency)))continue;visited.set(key(dependency),dependency);visit(dependency);}};
 visit(target);return [...visited.values()].filter(r=>!read.has(key(r)));
}
