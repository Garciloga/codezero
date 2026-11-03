import {contactHash,normalizeEmail,normalizePhone} from './identity.ts';
import {grantConsent} from './consent.ts';
import {sourceUsable} from './sources.ts';
import {PROTECTED_ATTRIBUTES,type AuthorizedSource,type Candidate,type Consent} from './model.ts';
export type ImportRow={name?:string;email?:string;phone?:string;skills?:string|string[];consent_evidence?:string;consent_purposes?:string;[k:string]:unknown};
export type ImportReport={source_id:string;received:number;created:Candidate[];merged:{candidate_id:string;row:number}[];rejected:{row:number;reason:string}[];suppressed:number;stripped_fields:string[]};
export const MAX_IMPORT_ROWS=2000;
export function normalizeSkills(raw:unknown){const list=Array.isArray(raw)?raw:String(raw??'').split(/[;,|]/);return [...new Set(list.map(s=>String(s).trim().toLowerCase().replace(/\s+/g,' ')).filter(s=>s.length>1&&s.length<=60))].slice(0,40);}
/**
 * Importación verificada: fuente autorizada vigente, consentimiento con evidencia por fila,
 * deduplicación SOLO por contacto consentido (hash de correo/teléfono), respeto de suppression list
 * y eliminación de atributos protegidos. Nunca dispara contacto.
 */
export function verifyImport(source:AuthorizedSource,rows:ImportRow[],existing:Candidate[],suppression:Set<string>,newId:()=>string,now=new Date()):ImportReport{
 const report:ImportReport={source_id:source.id,received:rows.length,created:[],merged:[],rejected:[],suppressed:0,stripped_fields:[]};
 if(!sourceUsable(source,now)){rows.forEach((_,i)=>report.rejected.push({row:i+1,reason:'SOURCE_NOT_AUTHORIZED'}));return report;}
 if(rows.length>MAX_IMPORT_ROWS){report.rejected.push({row:0,reason:'TOO_MANY_ROWS'});return report;}
 const stripped=new Set<string>();
 const index=new Map<string,Candidate>();
 for(const c of existing)for(const h of [c.email_hash,c.phone_hash])if(h)index.set(h,c);
 rows.forEach((row,i)=>{
  const n=i+1;
  for(const k of Object.keys(row))if(PROTECTED_ATTRIBUTES.includes(k.toLowerCase() as never))stripped.add(k);
  const email=normalizeEmail(String(row.email??'')),phone=normalizePhone(String(row.phone??''));
  if(!email&&!phone)return void report.rejected.push({row:n,reason:'NO_CONTACT'});
  const evidence=String(row.consent_evidence??'').trim();
  if(evidence.length<4)return void report.rejected.push({row:n,reason:'NO_CONSENT_EVIDENCE'});
  const eh=contactHash(email),ph=contactHash(phone);
  if((eh&&suppression.has(eh))||(ph&&suppression.has(ph))){report.suppressed++;return;}
  const purposes=String(row.consent_purposes||'contact,talent_pool').split(/[;,|]/).map(s=>s.trim()).filter(Boolean);
  let consents:Consent[];
  try{consents=purposes.map(p=>grantConsent(p as never,source.legal_basis==='consent'?'consent':source.legal_basis,evidence,now));}
  catch(e){return void report.rejected.push({row:n,reason:(e as Error).message});}
  const name=String(row.name??'').trim().slice(0,120)||'Sin nombre';
  const skills=normalizeSkills(row.skills);
  const match=(eh&&index.get(eh))||(ph&&index.get(ph));
  if(match){
   match.skills=[...new Set([...match.skills,...skills])].slice(0,40);
   match.consents=[...match.consents,...consents];
   if(!match.email_hash&&eh){match.email_hash=eh;index.set(eh,match);}
   if(!match.phone_hash&&ph){match.phone_hash=ph;index.set(ph,match);}
   report.merged.push({candidate_id:match.id,row:n});return;
  }
  const c:Candidate={id:newId(),display_name:name,email_hash:eh,phone_hash:ph,skills,source:source.kind,source_id:source.id,consents,status:'prospect',passive:source.kind!=='application',alumni:source.kind==='alumni',last_activity_at:now.toISOString()};
  report.created.push(c);for(const h of [eh,ph])if(h)index.set(h,c);
 });
 report.stripped_fields=[...stripped];
 return report;
}
/** CSV simple (comillas dobles soportadas). Las columnas se normalizan a minúsculas. */
export function parseCsv(text:string):ImportRow[]{
 const lines:string[][]=[];let row:string[]=[],cell='',q=false;
 const src=String(text??'').replace(/^﻿/,'');
 for(let i=0;i<src.length;i++){const ch=src[i];
  if(q){if(ch==='"'&&src[i+1]==='"'){cell+='"';i++;}else if(ch==='"')q=false;else cell+=ch;}
  else if(ch==='"')q=true;else if(ch===','){row.push(cell);cell='';}
  else if(ch==='\n'||ch==='\r'){if(ch==='\r'&&src[i+1]==='\n')i++;row.push(cell);if(row.some(c=>c.trim()))lines.push(row);row=[];cell='';}
  else cell+=ch;}
 row.push(cell);if(row.some(c=>c.trim()))lines.push(row);
 const [head,...body]=lines;if(!head)return [];
 const keys=head.map(h=>h.trim().toLowerCase());
 return body.map(r=>Object.fromEntries(keys.map((k,i)=>[k,(r[i]??'').trim()])));
}
