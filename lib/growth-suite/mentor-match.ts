export const TOPICS=['leadership','communication','customer-success','sales','technical','operations','data','career'] as const;
export type Topic=typeof TOPICS[number];
export type MentorPreference={user_id:string;organization_id:string;topics:string[];language:string;open_to_mentor:boolean;consent_at:string|null};
export type MentorCandidate={id:string;shared:Topic[];languageMatch:boolean;score:number};
/** No employee profiling, skill ranking, private performance data or automatic pair creation.
 * Topics are explicit self-selected interests; result is a *suggestion* only. */
export function mentorSuggestions(me:string,org:string,wishes:readonly string[],language:string,rows:readonly MentorPreference[]){
 const requested=[...new Set(wishes)].filter((t):t is Topic=>(TOPICS as readonly string[]).includes(t)).slice(0,5);
 if(!requested.length)return [] as MentorCandidate[];
 return rows.filter(r=>r&&r.user_id!==me&&r.organization_id===org&&r.open_to_mentor&&Boolean(r.consent_at)&&Array.isArray(r.topics))
  .map(r=>{const shared=requested.filter(t=>r.topics.includes(t));const languageMatch=language===r.language;
   return {id:r.user_id,shared,languageMatch,score:shared.length*2+(languageMatch?1:0)};})
  .filter(x=>x.shared.length>0).sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,12);
}
export function parseMentorPreference(raw:{topics:readonly unknown[];language:unknown;consent:unknown}){
 const topics=[...new Set(raw.topics.map(String))];
 const language=String(raw.language??'');
 if(topics.length>5||topics.some(t=>!(TOPICS as readonly string[]).includes(t))||!['es','en','pt','fr'].includes(language))
  return null;
 return {topics,language,open_to_mentor:raw.consent==='yes'};
}
