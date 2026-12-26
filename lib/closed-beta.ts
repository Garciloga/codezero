/** Closed beta with 10–20 learners. Target: 2 November 2026 (America/Mexico_City). */
export const CLOSED_BETA={cohort:'beta-2026-11',min:10,max:20,targetDate:'2026-11-02T23:59:59-06:00'} as const;
export type BetaStatus='invited'|'active'|'completed'|'withdrawn';
export const BETA_STATUS_LABELS:Record<BetaStatus,string>={invited:'Invitado',active:'Activo',completed:'Completó la beta',withdrawn:'Se retiró'};
export function betaReadiness(participants:{status:BetaStatus;consent_at:string|null}[],now=Date.now()){
 const active=participants.filter(p=>p.status==='active'&&p.consent_at).length;
 const reserved=participants.filter(p=>p.status!=='withdrawn').length;
 const daysLeft=Math.ceil((Date.parse(CLOSED_BETA.targetDate)-now)/86400000);
 const missing=Math.max(0,CLOSED_BETA.min-active);
 const status=active>=CLOSED_BETA.min?'ready':now>Date.parse(CLOSED_BETA.targetDate)?'missed':reserved>=CLOSED_BETA.min?'awaiting_consent':'recruiting';
 return {active,reserved,free:Math.max(0,CLOSED_BETA.max-reserved),missing,daysLeft,status} as const;
}
export const BETA_READINESS_LABELS={ready:'Lista: mínimo de 10 alumnos activos con consentimiento.',awaiting_consent:'Hay cupo reservado; faltan aceptaciones de consentimiento.',recruiting:'Faltan invitaciones para llegar a 10 alumnos.',missed:'La fecha meta pasó sin el mínimo de alumnos.'} as const;
export const BETA_CONSENT_TEXT='Participo de forma voluntaria en la beta cerrada de Garciloga. Entiendo que las funciones pueden cambiar o fallar, que mis comentarios se usan solo para mejorar el producto y que puedo retirarme en cualquier momento desde esta página.';
export function parseBetaFeedback(rating:unknown,message:unknown,area:unknown){
 const r=Number(rating),m=String(message??'').trim(),a=String(area??'');
 if(!Number.isInteger(r)||r<1||r>5||m.length<5||m.length>2000||!BETA_AREAS.includes(a as typeof BETA_AREAS[number]))return null;
 return {rating:r,message:m,area:a as typeof BETA_AREAS[number]};
}
export const BETA_AREAS=['learning','practice','assessment','mobile','billing','other'] as const;
export const BETA_AREA_LABELS:Record<typeof BETA_AREAS[number],string>={learning:'Lecciones',practice:'Prácticas',assessment:'Exámenes y proyectos',mobile:'Celular',billing:'Pagos y cuenta',other:'Otro'};
