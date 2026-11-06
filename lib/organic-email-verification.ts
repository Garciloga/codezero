import {createHmac,timingSafeEqual} from 'node:crypto';
import {ORGANIC_CONSENT_VERSION} from './organic-leads.ts';

export const MARKETING_EMAIL_VERIFY_TTL_MS=48*60*60*1000;
export type VerifyIntake={
 id:string;channel:string;contact_email:string|null;created_at:string;
 detail:Record<string,unknown>|null;
};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const emailRegex=/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;

export function verificationReady(env:Record<string,string|undefined>){
 if(env.GARCILOGA_LEAD_VERIFY_SEND_ENABLED!=='1'||env.GARCILOGA_LEAD_CAPTURE_ENABLED!=='1'||env.GARCILOGA_OPERATIONS_ENABLED!=='1')return false;
 if((env.GARCILOGA_LEAD_VERIFY_SECRET?.length??0)<32 || !env.GARCILOGA_LEAD_VERIFY_FROM||/[\r\n]/.test(env.GARCILOGA_LEAD_VERIFY_FROM))return false;
 try{const url=new URL(env.NEXT_PUBLIC_APP_URL??'');return url.protocol==='https:'&&url.pathname==='/'&&url.search===''&&url.hash==='';}
 catch{return false;}
}
export function verifyEmailToken(row:VerifyIntake,secret:string){
 const email=(row.contact_email??'').toLowerCase().trim();
 if(!uuid.test(row.id)||!emailRegex.test(email)||!Number.isFinite(Date.parse(row.created_at))||secret.length<32)
  throw Error('INVALID_VERIFICATION_DATA');
 return createHmac('sha256',secret).update('garciloga-email-optin:v1:'+row.id.toLowerCase()+':'+row.created_at+':'+email).digest('hex');
}
export function eligibleToVerify(row:VerifyIntake,now=Date.now()){
 if(row.channel!=='web'||row.detail?.marketing_opt_in!==true||row.detail?.privacy_consent!==ORGANIC_CONSENT_VERSION||!row.contact_email)return false;
 const age=now-Date.parse(row.created_at);
 return Number.isFinite(age)&&age>=0&&age<=MARKETING_EMAIL_VERIFY_TTL_MS && !row.detail.marketing_email_verified_at;
}
export function validEmailToken(row:VerifyIntake,token:string,secret:string,now=Date.now()){
 if(!/^[a-f0-9]{64}$/i.test(token)||!eligibleToVerify(row,now))return false;
 try{const expected=Buffer.from(verifyEmailToken(row,secret),'hex'),actual=Buffer.from(token,'hex');
 return expected.length===actual.length&&timingSafeEqual(expected,actual);}
 catch{return false;}
}
export function verificationNotice(row:VerifyIntake,appUrl:string,secret:string){
 const url=new URL(appUrl);
 if(url.protocol!=='https:')throw Error('INVALID_APP_URL');
 const link=new URL('/marketing/confirmar-correo',url.origin);
 link.searchParams.set('intake',row.id);
 link.searchParams.set('token',verifyEmailToken(row,secret));
 return {
  subject:'Garciloga · verifica tu correo para recibir novedades',
  text:[
   'Se solicitó recibir comunicaciones comerciales de Garciloga usando este correo.',
   '',
   'Si fuiste tú, confirma tu dirección desde este enlace:',
   link.toString(),
   '',
   'Si no solicitaste recibir novedades, ignora este mensaje. No se enviarán seguimientos comerciales sin esta confirmación.',
   'El enlace caduca 48 horas después de la solicitud original.',
   '',
   'Garciloga'
  ].join('\n')
 };
}
export function verifiedForFollowup(row:VerifyIntake,now=Date.now()){
 const detail=row.detail;
 if(!detail||detail.marketing_opt_in!==true||detail.privacy_consent!==ORGANIC_CONSENT_VERSION)return false;
 const verified=detail.marketing_email_verified_at;
 const at=typeof verified==='string'?Date.parse(verified):NaN,created=Date.parse(row.created_at);
 return typeof detail.marketing_email_verified_for==='string'&&
  detail.marketing_email_verified_for===(row.contact_email??'').toLowerCase() &&
  detail.marketing_email_verified_consent_version===ORGANIC_CONSENT_VERSION &&
  Number.isFinite(at)&&Number.isFinite(created)&&at>=created&&at<=created+MARKETING_EMAIL_VERIFY_TTL_MS&&at<=now;
}
