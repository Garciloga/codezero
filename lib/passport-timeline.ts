/**
 * B4 · Pasaporte profesional. Pure projections over the canonical evidence the passport already reads.
 * Separates practice (self/auto), human-reviewed evidence and certificates; never turns practice or
 * an unreviewed Detroid path into a demonstrated skill. Caller passes only the person's own records.
 */
import {COMPETENCIES,type CompetencyEvidence,type CompetencyKey} from './competency-matrix.ts';

export type PassportSource='detroid'|'project'|'course';
export type TimelineEntry={id:string;date:string;source:PassportSource;activity:string;caseKey:string;context:'personal'|'company';
 reviewer:'manager'|'admin';assistance:CompetencyEvidence['assistance'];scores:Partial<Record<CompetencyKey,number>>;reevaluation:boolean};
const human=(e:CompetencyEvidence)=>e.review_source==='manager'||e.review_source==='admin';
const source=(e:CompetencyEvidence):PassportSource=>e.activity_key.startsWith('detroid')?'detroid':e.kind==='project'||e.kind==='capstone'?'project':'course';
const valid=(e:CompetencyEvidence,now:number)=>Number.isFinite(Date.parse(e.observed_at))&&Date.parse(e.observed_at)<=now;

/** Reviewed, error-free evidence only; the latest human review per case wins (corrections replace, history stays in the source). */
export function passportTimeline(evidence:readonly CompetencyEvidence[],now=new Date()):TimelineEntry[]{
 const at=now.getTime(),latest=new Map<string,CompetencyEvidence>();
 for(const e of evidence){
  if(!human(e)||e.critical_errors.length||!valid(e,at))continue;
  const key=(e.organization_id??'personal')+'|'+e.independent_key,old=latest.get(key);
  if(!old||e.observed_at>old.observed_at||(e.observed_at===old.observed_at&&e.id>old.id))latest.set(key,e);
 }
 return [...latest.values()].sort((a,b)=>b.observed_at.localeCompare(a.observed_at)||b.id.localeCompare(a.id)).map(e=>({
  id:e.id,date:e.observed_at.slice(0,10),source:source(e),activity:e.activity_key,caseKey:e.independent_key,context:e.organization_id?'company':'personal',
  reviewer:e.review_source as 'manager'|'admin',assistance:e.assistance,
  scores:Object.fromEntries(Object.entries(e.competency_scores).filter(([k,v])=>k in COMPETENCIES&&Number.isInteger(v))) as TimelineEntry['scores'],
  reevaluation:Boolean(e.reevaluation_of)}));
}

/** Evolution needs two different reviewed cases: first vs latest score. One case is "insufficient", never a trend. */
export function passportEvolution(timeline:readonly TimelineEntry[]){
 return (Object.keys(COMPETENCIES) as CompetencyKey[]).map(key=>{
  const rows=timeline.filter(t=>Number.isInteger(t.scores[key])).slice().sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
  const cases=new Set(rows.map(r=>r.caseKey)).size;
  if(cases<2)return {key,name:COMPETENCIES[key],cases,state:'insufficient' as const,first:null,latest:null,from:null,to:null};
  const first=rows[0],last=rows.at(-1)!;
  return {key,name:COMPETENCIES[key],cases,state:'comparable' as const,first:first.scores[key]!,latest:last.scores[key]!,from:first.date,to:last.date};
 }).filter(r=>r.cases>0);
}

/** The three kinds the passport must never mix. */
export function passportKinds(evidence:readonly CompetencyEvidence[],certificates:number|null,now=new Date()){
 const at=now.getTime(),ok=evidence.filter(e=>valid(e,at));
 return {practice:new Set(ok.filter(e=>!human(e)).map(e=>e.independent_key)).size,reviewed:passportTimeline(ok,now).length,certificates};
}

export type PassportExport={format:'garciloga-passport';version:1;generatedAt:string;subject:string;scope:'personal'|'personal_and_company';
 notice:string;competencies:{key:CompetencyKey;name:string;level:number;reviewedCases:number}[];timeline:Omit<TimelineEntry,'id'>[];certificates:{title:string;issuedAt:string}[]};
/** Opt-in, private download. Excludes reviewer identity and feedback text; company evidence only with explicit choice. */
export function passportExport(input:{name:string;consent:boolean;includeCompany:boolean;now:Date;
 competencies:readonly {key:string;level:number;count:number}[];evidence:readonly CompetencyEvidence[];certificates:readonly {title:string;issued_at:string}[]}):PassportExport{
 if(input.consent!==true)throw Error('CONSENT_REQUIRED');
 const timeline=passportTimeline(input.evidence,input.now).filter(t=>input.includeCompany||t.context==='personal');
 const casesBy=(key:CompetencyKey)=>new Set(timeline.filter(t=>Number.isInteger(t.scores[key])).map(t=>t.caseKey)).size;
 return {format:'garciloga-passport',version:1,generatedAt:input.now.toISOString(),subject:input.name.slice(0,120),scope:input.includeCompany?'personal_and_company':'personal',
  notice:'Exportado por su titular. Incluye solo evidencia revisada por personas; la práctica no revisada y las exploraciones no son competencias demostradas.',
  // A level is exported only when it is demonstrated (≥3 independent cases) and backed by the cases included in this scope.
  competencies:input.competencies.filter(c=>c.key in COMPETENCIES&&c.count>=3&&c.level>=1&&casesBy(c.key as CompetencyKey)>=3).map(c=>({key:c.key as CompetencyKey,name:COMPETENCIES[c.key as CompetencyKey],level:c.level,reviewedCases:casesBy(c.key as CompetencyKey)})),
  timeline:timeline.map(({id:_id,...rest})=>rest),
  certificates:input.certificates.filter(c=>Number.isFinite(Date.parse(c.issued_at))).map(c=>({title:c.title.slice(0,200),issuedAt:c.issued_at.slice(0,10)}))};
}
