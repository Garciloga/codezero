import published from '../../position-curricula/published.json' with {type:'json'};
import {normalizeSkills} from '../network/import.ts';

export const DIRECTORY_CONSENT_VERSION='talent-private-directory-2026-11-03-v1';
export const DIRECTORY_CONSENT_DAYS=180;
export const DIRECTORY_LEVELS=['junior','mid','senior','unspecified'] as const;
export type DirectoryLevel=typeof DIRECTORY_LEVELS[number];
export type DirectoryService='evaluation'|'presentation'|'both';
export const DIRECTORY_SERVICES=['evaluation','presentation','both'] as const;
export type DirectoryInput={program_key:string;professional_name:string;skills:string[];experience_level:DirectoryLevel;agree:boolean};
export type DirectoryProfile={
 id:string;user_id:string;network_id:string;program_key:string;professional_name:string;skills:string[];
 experience_level:DirectoryLevel;discoverable:boolean;consent_version:string;
 consent_at:string|null;consent_expires_at:string|null;revoked_at:string|null;
};
export function validProgram(key:unknown):key is string {
 return typeof key==='string'&&published.some(p=>p.key===key);
}
export function parseDirectoryInput(raw:unknown):DirectoryInput {
 if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('TALENT_INVALID_INPUT');
 const v=raw as Record<string,unknown>;
 if(Object.keys(v).some(k=>!['program_key','professional_name','skills','experience_level','agree'].includes(k))
  ||!validProgram(v.program_key)||v.agree!==true)throw Error('TALENT_INVALID_INPUT');
 const professional_name=String(v.professional_name??'').trim();
 if(professional_name.length<2||professional_name.length>120||/[\u0000-\u001f\u007f]/.test(professional_name))
  throw Error('TALENT_INVALID_INPUT');
 if(!Array.isArray(v.skills)||v.skills.length>20||v.skills.some(s=>typeof s!=='string'))
  throw Error('TALENT_INVALID_INPUT');
 const skills=normalizeSkills(v.skills);
 if(!skills.length||skills.length>20||!DIRECTORY_LEVELS.includes(v.experience_level as DirectoryLevel))
  throw Error('TALENT_INVALID_INPUT');
 return {program_key:v.program_key,professional_name,skills,
  experience_level:v.experience_level as DirectoryLevel,agree:true};
}
export function profileActive(p:Pick<DirectoryProfile,'discoverable'|'revoked_at'|'consent_at'|'consent_expires_at'>,now=new Date()){
 return p.discoverable===true&&!p.revoked_at&&!!p.consent_at&&!!p.consent_expires_at
   &&Date.parse(p.consent_at)<=now.getTime()&&Date.parse(p.consent_expires_at)>now.getTime();
}
export function anonymousCard(p:Pick<DirectoryProfile,'id'|'program_key'|'skills'|'experience_level'>){
 return {id:p.id,program_key:p.program_key,skills:p.skills.slice(0,20),
  experience_level:p.experience_level,verification:'self_reported' as const};
}
