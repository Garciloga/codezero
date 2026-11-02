/** Private enterprise courses: plain-text lessons, links and reading progress. */
export type CompanyLesson={title:string;body:string;minutes:number;resourceUrl:string|null};
export type CompanyCourseContent={title:string;summary:string;lessons:CompanyLesson[]};
export const MAX_COMPANY_LESSONS=12;
const text=(v:unknown,min:number,max:number)=>typeof v==='string'&&v.trim().length>=min&&v.trim().length<=max;
export function safeResourceUrl(value:unknown):string|null|false{
 if(value===null||value===undefined||value==='')return null;
 if(typeof value!=='string'||value.length>700)return false;
 try{
  const u=new URL(value.trim());
  return u.protocol==='https:'&&Boolean(u.hostname)&&!u.username&&!u.password?u.toString():false;
 }catch{return false;}
}
/** A draft may be empty; any submitted course must contain at least one complete lesson. */
export function validateCompanyContent(raw:unknown,allowEmpty=false):CompanyCourseContent|null{
 if(!raw||typeof raw!=='object')return null;
 const r=raw as Record<string,unknown>;
 if(!text(r.title,3,120)||!text(r.summary,20,1200)||!Array.isArray(r.lessons)||r.lessons.length>MAX_COMPANY_LESSONS||(!allowEmpty&&!r.lessons.length))return null;
 const lessons:CompanyLesson[]=[];
 for(const rawLesson of r.lessons){
  if(!rawLesson||typeof rawLesson!=='object')return null;
  const l=rawLesson as Record<string,unknown>;
  if(!text(l.title,3,160)||!text(l.body,20,8000)||!Number.isInteger(l.minutes)||Number(l.minutes)<1||Number(l.minutes)>240)return null;
  const resourceUrl=safeResourceUrl(l.resourceUrl);
  if(resourceUrl===false)return null;
  lessons.push({title:String(l.title).trim(),body:String(l.body).trim(),minutes:Number(l.minutes),resourceUrl});
 }
 return {title:String(r.title).trim(),summary:String(r.summary).trim(),lessons};
}
export function companyContentFromForm(form:FormData,create=false):CompanyCourseContent|null{
 const title=form.get('title'),summary=form.get('summary');
 if(typeof title!=='string'||typeof summary!=='string')return null;
 if(create)return validateCompanyContent({title,summary,lessons:[]},true);
 const titles=form.getAll('lesson_title'),bodies=form.getAll('lesson_body'),minutes=form.getAll('lesson_minutes'),urls=form.getAll('lesson_url');
 if(titles.length!==bodies.length||titles.length!==minutes.length||titles.length!==urls.length||titles.length>MAX_COMPANY_LESSONS)return null;
 const lessons:CompanyLesson[]=[];
 for(let i=0;i<titles.length;i++){
  const title=titles[i],body=bodies[i],duration=minutes[i],url=urls[i];
  if([title,body,duration,url].some(x=>typeof x!=='string'))return null;
  if(!String(title).trim()&&!String(body).trim()&&!String(url).trim())continue;
  if(!/^(?:[1-9]|[1-9]\\d|1\\d\\d|2[0-3]\\d|240)$/.test(String(duration)))return null;
  lessons.push({title:String(title),body:String(body),minutes:Number(duration),resourceUrl:String(url).trim()||null});
 }
 return validateCompanyContent({title,summary,lessons},true);
}
export const COMPANY_COURSE_STATES=['draft','in_review','changes_requested','published'] as const;
export type CompanyCourseState=typeof COMPANY_COURSE_STATES[number];
