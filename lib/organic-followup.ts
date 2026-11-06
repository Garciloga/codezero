import {createHmac,timingSafeEqual} from 'node:crypto';
import {ORGANIC_CONSENT_VERSION} from './organic-leads.ts';
import {verifiedForFollowup} from './organic-email-verification.ts';

export const FOLLOWUP_MIN_AGE_MS=72*60*60*1000;
export const FOLLOWUP_MAX_AGE_MS=7*24*60*60*1000;
export const FOLLOWUP_BATCH_LIMIT=10;
export type FollowupCandidate={
 id:string;account_id:string;channel:string;created_at:string;
 contact_email:string|null;contact_name:string|null;product:string|null;
 detail:Record<string,unknown>|null;
};
export type FollowupStatus='eligible'|'no_consent'|'wrong_channel'|'outside_window'|'invalid_contact'|'unverified_email'|'not_open';

export function followupStatus(row:FollowupCandidate,stage:string|null,now=Date.now()):FollowupStatus{
 if(row.channel!=='web')return 'wrong_channel';
 if(row.detail?.marketing_opt_in!==true || row.detail.privacy_consent!==ORGANIC_CONSENT_VERSION)return 'no_consent';
 if(!row.contact_email || row.contact_email.length>200 || !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(row.contact_email))return 'invalid_contact';
 if(!verifiedForFollowup(row,now))return 'unverified_email';
 const age=now-Date.parse(row.created_at);
 if(!Number.isFinite(age)||age<FOLLOWUP_MIN_AGE_MS||age>FOLLOWUP_MAX_AGE_MS)return 'outside_window';
 return stage==='lead'||stage==='contacted'?'eligible':'not_open';
}
export function followupReady(env:Record<string,string|undefined>){
 if(env.GARCILOGA_LEAD_FOLLOWUP_ENABLED!=='1'||env.GARCILOGA_LEAD_CAPTURE_ENABLED!=='1'||env.GARCILOGA_OPERATIONS_ENABLED!=='1')return false;
 if(!env.GARCILOGA_LEAD_FOLLOWUP_FROM||/[\r\n]/.test(env.GARCILOGA_LEAD_FOLLOWUP_FROM))return false;
 if((env.GARCILOGA_LEAD_FOLLOWUP_SECRET?.length??0)<32)return false;
 try{const u=new URL(env.NEXT_PUBLIC_APP_URL??'');return u.protocol==='https:'&&u.pathname==='/'&&u.search===''&&u.hash==='';}
 catch{return false;}
}
/** Evaluating eligibility never grants permission to queue a message. */
export function followupSendAllowed(env:Record<string,string|undefined>){
 return followupReady(env)&&env.GARCILOGA_LEAD_FOLLOWUP_SEND_ENABLED==='1';
}
export function optoutToken(intakeId:string,secret:string){
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(intakeId)||secret.length<32)throw Error('INVALID_PREFERENCE_TOKEN');
 return createHmac('sha256',secret).update('organic-followup-optout:v1:'+intakeId.toLowerCase()).digest('hex');
}
export function validOptoutToken(intakeId:string,token:string,secret:string){
 if(!/^[0-9a-f]{64}$/i.test(token)||secret.length<32)return false;
 try{const expected=Buffer.from(optoutToken(intakeId,secret),'hex'),actual=Buffer.from(token,'hex');
 return actual.length===expected.length&&timingSafeEqual(actual,expected);}
 catch{return false;}
}
export function followupDedupe(email:string,secret:string){
 if(secret.length<32)throw Error('MISSING_FOLLOWUP_SECRET');
 return 'crm-followup:'+createHmac('sha256',secret).update('once:v1:'+email.trim().toLowerCase()).digest('hex').slice(0,48);
}
export function followupMessage(row:FollowupCandidate,appUrl:string,secret:string){
 const origin=new URL(appUrl);
 if(origin.protocol!=='https:')throw Error('INVALID_APP_URL');
 const names:Record<string,{label:string;link:string}>={
  enterprise:{label:'la suite empresarial modular',link:'/planes'},
  workforce:{label:'el control de asistencia y tiempo',link:'/roadmap'},
  time_off:{label:'las solicitudes de ausencias y vacaciones',link:'/roadmap'},
  development:{label:'la formación y el desarrollo de equipos',link:'/companies'},
  prisma:{label:'los escenarios formativos de PRISMA',link:'/experiencia'},
  talent:{label:'Garciloga Talent',link:'/garciloga-talent'},
  general:{label:'las soluciones de Garciloga',link:'/soluciones'},
 };
 const selected=names[row.product??'']??names.general;
 const unsubscribe=new URL('/marketing/preferencias',origin.origin);
 unsubscribe.searchParams.set('intake',row.id);
 unsubscribe.searchParams.set('token',optoutToken(row.id,secret));
 const clean=(row.contact_name??'').split(/\r|\n|\\+[rn]/)[0].replace(/[\u0000-\u001f\u007f]/g,' ').trim().split(/\s+/)[0].slice(0,45);
 return {
  subject:'Garciloga · información para tu empresa',
  text:[
   'Hola'+(clean?' '+clean:'')+',',
   '',
   'Hace unos días solicitaste información sobre '+selected.label+'.',
   'Si sigues explorando opciones para tu empresa, aquí tienes la información pública:',
   new URL(selected.link,origin.origin).toString(),
   '',
   'Consulta la disponibilidad y las condiciones vigentes antes de contratar; este correo no confirma una demostración, una reserva ni una suscripción.',
   'Recibes este único seguimiento porque marcaste voluntariamente la opción de comunicaciones comerciales al enviar tu solicitud.',
   'Para no recibir seguimientos comerciales de este formulario:',
   unsubscribe.toString(),
   '',
   'Garciloga'
  ].join('\n')
 };
}
