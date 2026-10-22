/**
 * Bloque 2 · AC-08 · Talleres guiados. Contrato puro de validación y de evidencia de participación.
 * La evidencia es asistencia confirmada por la persona facilitadora más el ejercicio entregado; no
 * acredita competencias, no emite certificados y no se comparte con empresas.
 */
export const workshopsEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_WORKSHOPS==='1';
export type WorkshopResource={label:string;url:string};
export type WorkshopInput={slug:string;title:string;description:string;exercise:string;resources:WorkshopResource[];starts_at:string;duration_minutes:number;capacity:number;meeting_url:string|null};
export const EXERCISE_WINDOW_DAYS=7;
export const STATE_LABELS={draft:'Borrador',published:'Publicado',cancelled:'Cancelado',closed:'Cerrado'} as const;
export type WorkshopState=keyof typeof STATE_LABELS;
export const ADMIN_ACTIONS=['publish','cancel','close'] as const;
const NEXT:Record<(typeof ADMIN_ACTIONS)[number],{from:WorkshopState[];to:WorkshopState}>={publish:{from:['draft'],to:'published'},cancel:{from:['draft','published'],to:'cancelled'},close:{from:['published'],to:'closed'}};
export function workshopTransition(state:string,action:string):WorkshopState|null{
 const rule=NEXT[action as keyof typeof NEXT];return rule&&rule.from.includes(state as WorkshopState)?rule.to:null;
}

const httpsUrl=(v:string)=>{try{const u=new URL(v);return u.protocol==='https:'&&v.length<=500;}catch{return false;}};
/** Lines "Etiqueta | https://…"; at most 10, https only. */
export function parseResources(raw:string):WorkshopResource[]|null{
 const lines=raw.split('\n').map(l=>l.trim()).filter(Boolean);if(lines.length>10)return null;
 const out:WorkshopResource[]=[];
 for(const line of lines){const [label,url]=line.split('|').map(x=>x?.trim()??'');if(!label||label.length>120||!url||!httpsUrl(url))return null;out.push({label,url});}
 return out;
}
const str=(v:unknown,min:number,max:number)=>typeof v==='string'&&v.trim().length>=min&&v.length<=max;
export function parseWorkshop(f:Record<string,unknown>,now=Date.now()):WorkshopInput|null{
 const slug=String(f.slug??'').trim(),starts=Date.parse(String(f.starts_at??''));
 const duration=Number(f.duration_minutes),capacity=Number(f.capacity),meeting=String(f.meeting_url??'').trim();
 if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)||slug.length<3||slug.length>60)return null;
 if(!str(f.title,3,120)||!str(f.description,20,2000)||!str(f.exercise,20,2000))return null;
 if(Number.isNaN(starts)||starts<=now)return null;
 if(!Number.isInteger(duration)||duration<15||duration>480||!Number.isInteger(capacity)||capacity<1||capacity>500)return null;
 if(meeting&&!httpsUrl(meeting))return null;
 const resources=parseResources(String(f.resources??''));if(!resources)return null;
 return {slug,title:String(f.title).trim(),description:String(f.description).trim(),exercise:String(f.exercise).trim(),resources,starts_at:new Date(starts).toISOString(),duration_minutes:duration,capacity,meeting_url:meeting||null};
}

export type Participation={registered:boolean;attendance:'pending'|'attended'|'absent';submitted:boolean};
/** Participation evidence needs both: facilitator-confirmed attendance and a submitted exercise. */
export function participationEvidence(p:Participation|null):'none'|'registered'|'partial'|'complete'{
 if(!p||!p.registered)return 'none';
 if(p.attendance==='attended'&&p.submitted)return 'complete';
 return p.attendance==='attended'||p.submitted?'partial':'registered';
}
export function exerciseOpen(startsAt:string,now=Date.now()){
 const s=Date.parse(startsAt);return now>=s&&now<=s+EXERCISE_WINDOW_DAYS*86400000;
}
