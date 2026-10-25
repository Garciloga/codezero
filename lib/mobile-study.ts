/** Account-owned study state. Never a competency grade or a source of billing entitlement. */
export const STUDY_SETTINGS={goal:1,timeZone:'UTC',dailyHour:18,dailyMinute:0,riskHour:21,riskMinute:0,enabled:false,mutedUntil:0};
const uuid=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
export const validStudyScope=(v:unknown):v is string=>typeof v==='string'&&(v==='personal'||uuid.test(v));
export type StudySettings=typeof STUDY_SETTINGS;
export type StudyEvent={id:string;kind:'settings'|'study'|'reflection'|'checkpoint';scope:string;day:string;at:number;body:Record<string,unknown>};
const keys=(v:object)=>Object.keys(v).sort().join(',');
export function validStudySettings(v:unknown):v is StudySettings{
 if(!v||typeof v!=='object'||Array.isArray(v)||keys(v)!==keys(STUDY_SETTINGS))return false;
 const s=v as StudySettings;
 if(!Number.isInteger(s.goal)||s.goal<1||s.goal>5||typeof s.enabled!=='boolean'||!Number.isSafeInteger(s.mutedUntil)||s.mutedUntil<0)return false;
 if(![s.dailyHour,s.riskHour].every(n=>Number.isInteger(n)&&n>=0&&n<24)||![s.dailyMinute,s.riskMinute].every(n=>Number.isInteger(n)&&n>=0&&n<60))return false;
 if(typeof s.timeZone!=='string'||s.timeZone.length>100)return false;
 try{new Intl.DateTimeFormat('en',{timeZone:s.timeZone}).format();return true;}catch{return false;}
}
export function parseStudyEvents(raw:unknown):StudyEvent[]|null{
 if(!Array.isArray(raw)||raw.length>20)return null;
 const ids=new Set<string>();
 for(const e of raw){
  if(!e||typeof e!=='object'||keys(e)!=='at,body,day,id,kind,scope'||typeof e.id!=='string'||!uuid.test(e.id)||ids.has(e.id)||!validStudyScope(e.scope))return null;
  ids.add(e.id);
  if(!Number.isSafeInteger(e.at)||e.at<946684800000||e.at>4102444800000||typeof e.day!=='string'||!/^20\d\d-\d\d-\d\d$/.test(e.day))return null;
  const date=new Date(e.day+'T12:00:00Z');if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==e.day)return null;
  const b=e.body;if(!b||typeof b!=='object'||Array.isArray(b))return null;
  if(e.kind==='settings'){
   if(e.scope!=='personal'||keys(b)!=='baseRevision,settings'||!Number.isSafeInteger(b.baseRevision)||b.baseRevision<0||!validStudySettings(b.settings))return null;
  }else if(e.kind==='reflection'){
   if(keys(b)!=='text'||typeof b.text!=='string'||!b.text.trim()||b.text.length>2000)return null;
  }else if(e.kind==='study'){
   if(keys(b)!=='item'||typeof b.item!=='string'||!/^[A-Za-z0-9:_-]{1,180}$/.test(b.item))return null;
  }else if(e.kind==='checkpoint'){
   if(keys(b)!=='answers,baseRevision,contentRevision,draft,item,scroll'||typeof b.item!=='string'||!/^[A-Za-z0-9:_-]{1,180}$/.test(b.item)||typeof b.contentRevision!=='string'||!/^[a-f0-9]{64}$/.test(b.contentRevision))return null;
   if(!Number.isSafeInteger(b.baseRevision)||b.baseRevision<0||!Number.isInteger(b.scroll)||b.scroll<0||b.scroll>100||typeof b.draft!=='string'||b.draft.length>24000||!Array.isArray(b.answers)||b.answers.length>20||!b.answers.every((n:unknown)=>Number.isInteger(n)&&(n as number)>=-1&&(n as number)<=9))return null;
  }else return null;
 }
 return raw as StudyEvent[];
}
export const studyRemindersEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_MOBILE_STUDY_REMINDERS==='1';
export function studyKind(href:string):'daily'|'risk'|null{
 const m=/^\/mobile\?studyKind=(daily|risk)$/.exec(href);return m?m[1] as 'daily'|'risk':null;
}
