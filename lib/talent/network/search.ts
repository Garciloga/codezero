import {hasConsent} from './consent.ts';
import {PROTECTED_ATTRIBUTES,type Candidate,type Partner,type SourceKind} from './model.ts';
import {normalizeSkills} from './import.ts';
export type SearchQuery={skills:string[];match?:'all'|'any';sources?:SourceKind[];passive_only?:boolean;alumni_only?:boolean;[k:string]:unknown};
export type SearchHit={id:string;display_name:string;skills:string[];matched:string[];score:number;source:SourceKind;contactable:boolean};
const ALLOWED_KEYS=new Set(['skills','match','sources','passive_only','alumni_only']);
/** Rechaza cualquier filtro sobre atributos protegidos o desconocidos. */
export function validateQuery(q:SearchQuery){
 for(const k of Object.keys(q)){
  if(PROTECTED_ATTRIBUTES.includes(k.toLowerCase() as never))return {ok:false as const,error:'PROTECTED_ATTRIBUTE:'+k};
  if(!ALLOWED_KEYS.has(k))return {ok:false as const,error:'UNKNOWN_FILTER:'+k};
 }
 const skills=normalizeSkills(q.skills);if(!skills.length)return {ok:false as const,error:'SKILLS_REQUIRED'};
 return {ok:true as const,query:{...q,skills}};
}
/** Búsqueda segmentada por skills: solo candidatos con consentimiento talent_pool vigente; orden por evidencia de skills, nunca por atributos personales. */
export function searchTalent(pool:Candidate[],q:SearchQuery,now=new Date()):SearchHit[]{
 const v=validateQuery(q);if(!v.ok)throw Error(v.error);
 const want=v.query.skills;
 return pool.filter(c=>hasConsent(c,'talent_pool',now)
  &&(!q.sources?.length||q.sources.includes(c.source))&&(!q.passive_only||c.passive)&&(!q.alumni_only||c.alumni))
  .map(c=>{const matched=want.filter(s=>c.skills.includes(s));return {id:c.id,display_name:c.display_name,skills:c.skills,matched,score:Math.round(matched.length/want.length*100),source:c.source,contactable:hasConsent(c,'contact',now)};})
  .filter(h=>q.match==='any'?h.matched.length>0:h.matched.length===want.length)
  .sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));
}
/** Passive Talent Radar: perfiles pasivos con consentimiento y skills afines, sin contacto automático. */
export function passiveRadar(pool:Candidate[],skills:string[],now=new Date()){return searchTalent(pool,{skills,match:'any',passive_only:true},now).filter(h=>h.score>=50);}
/** Talent Rediscovery: candidatos previos; el CV/assessment solo se reutiliza con consentimiento específico. */
export function rediscover(pool:Candidate[],skills:string[],now=new Date()){
 return searchTalent(pool,{skills,match:'any'},now).map(h=>{const c=pool.find(x=>x.id===h.id)!;return {...h,can_reuse_cv:hasConsent(c,'reuse_cv',now),can_reuse_assessment:hasConsent(c,'reuse_assessment',now)};});
}
/** Talent Partner Network: el partner solo ve skills permitidas y candidatos que consintieron compartirse. */
export function partnerView(partner:Partner,pool:Candidate[],q:SearchQuery,now=new Date()){
 if(!partner.active||Date.parse(partner.expires_at)<=now.getTime()||!partner.scopes.includes('share_with_partner'))throw Error('PARTNER_SCOPE');
 const skills=normalizeSkills(q.skills);
 if(skills.some(s=>!partner.allowed_skills.includes(s)))throw Error('PARTNER_SKILL_OUT_OF_SCOPE');
 return searchTalent(pool.filter(c=>hasConsent(c,'share_with_partner',now)),{...q,skills},now)
  .map(h=>({id:h.id,skills:h.skills.filter(s=>partner.allowed_skills.includes(s)),score:h.score}));
}
