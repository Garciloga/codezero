import 'server-only';

export type TalentService = 'headhunting_success' | 'talent_per_use';
export const MODES: TalentService[] = ['headhunting_success','talent_per_use'];
export const BRIEF_FIELDS = [
 'department','seniority','reason','employmentType','workMode','location','schedule',
 'benefits','bonuses','responsibilities','requirements','competencies','tools',
 'yearsExperience','industryExperience','languages','certifications','culture',
 'reportingLine','teamSize','success30','success60','success90','interviewProcess',
 'decisionMaker','idealStart','urgency','pastSearch','targetCompanies',
 'restrictedCompanies','confidentialInstructions','other'
] as const;
export type BriefKey = typeof BRIEF_FIELDS[number];

export function clean(value:unknown,max=160):string {
 if(typeof value!=='string')return '';
 return value.trim().replace(/\u0000/g,'').slice(0,max);
}
export function validEmail(v:string){return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=254;}
export function validUUID(v:unknown):v is string {
 return typeof v==='string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
}
export function parseBrief(value:unknown): Record<BriefKey,string>|null {
 if(!value||typeof value!=='object'||Array.isArray(value))return null;
 const data=value as Record<string,unknown>;
 const brief={} as Record<BriefKey,string>;
 for(const field of BRIEF_FIELDS)brief[field]=clean(data[field],2000);
 if(brief.responsibilities.length<10||brief.requirements.length<10||brief.competencies.length<5)return null;
 return brief;
}
export function validSalary(min:unknown,max:unknown){
 const lo=Number(min),hi=Number(max);
 return Number.isSafeInteger(lo)&&Number.isSafeInteger(hi)&&lo>=0&&hi>=lo&&hi<=50000000;
}
export const ACTIVE_STATUSES=['submitted','reviewing','quoted','payment_pending','accepted','sourcing','shortlist','interviews','hired'];
