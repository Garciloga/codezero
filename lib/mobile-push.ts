/**
 * PR #220 · M2 Push remoto. Contrato puro: activación, categorías, payload sin datos privados,
 * firma de JWT (FCM HTTP v1 y APNs) y clasificación de respuestas del proveedor.
 * El aviso remoto solo dice que hay algo nuevo y abre la bandeja: nada de nombres, títulos ni notas.
 */
import {createSign,createPrivateKey} from "node:crypto";
import {studyKind} from './mobile-study.ts';

export const PUSH_CATEGORIES=["assignment","review","weekly","invitation","ticket","message","mentoring","news","operations","workshop","study"] as const;
export type PushCategory=typeof PUSH_CATEGORIES[number];
export type PushPlatform="android"|"ios";
export const isPushCategory=(v:unknown):v is PushCategory=>typeof v==="string"&&(PUSH_CATEGORIES as readonly string[]).includes(v);
export const isPlatform=(v:unknown):v is PushPlatform=>v==="android"||v==="ios";
export const validInstallationId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{16,64}$/.test(v);
export const validPushToken=(v:unknown):v is string=>typeof v==="string"&&v.length>=32&&v.length<=4096&&!/\s/.test(v);

export const mobilePushEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_MOBILE_PUSH==="1";
export const fcmConfigured=(env:Record<string,string|undefined>=process.env)=>parseServiceAccount(env.FCM_SERVICE_ACCOUNT_JSON)!==null;
export const apnsConfigured=(env:Record<string,string|undefined>=process.env)=>Boolean(env.APNS_KEY_P8&&env.APNS_KEY_ID&&env.APNS_TEAM_ID&&env.APNS_BUNDLE_ID);

const GENERIC:Record<PushCategory,string>={
 assignment:"Tienes una asignación nueva",review:"Hay una revisión nueva",weekly:"Ya está el caso de la semana",
 invitation:"Tienes una invitación",ticket:"Respondieron tu ticket de soporte",message:"Hay un mensaje nuevo en tu compañía",
 mentoring:"Tu mentoría tiene novedades",news:"Hay novedades en Garciloga",operations:"Hay un aviso operativo",workshop:"Tu taller empieza pronto",
 study:"Continúa tu aprendizaje y alcanza tu meta diaria",
};
/** Only internal relative routes reach the device; anything else opens the inbox. */
export function safeHref(href:unknown){
 return typeof href==="string"&&/^\/[A-Za-z0-9/_?=&.%-]*$/.test(href)&&!href.startsWith("//")&&href.length<=300?href:"/notifications";
}
export function pushText(category:string){return {title:"Garciloga",body:isPushCategory(category)?GENERIC[category]:"Tienes un aviso nuevo"};}

export function fcmMessage(token:string,category:string,href:string){
 const t=pushText(category);
 const kind=category==='study'?studyKind(href):null;
 // Data-only: background notification payloads bypass onMessageReceived and therefore local mute/opt-out.
 return {message:{token,data:{href:safeHref(href),category:isPushCategory(category)?category:"news",title:t.title,body:t.body,...(kind?{studyKind:kind}:{})},
  android:{priority:"NORMAL",...(kind?{ttl:'900s',collapse_key:'study-'+kind}:{})}}};
}
export function apnsPayload(category:string,href:string){
 const t=pushText(category);
 return {aps:{alert:t,sound:"default","thread-id":isPushCategory(category)?category:"news"},href:safeHref(href)};
}

const b64url=(v:string|Buffer)=>Buffer.from(v).toString("base64url");
/** Google service-account assertion for the FCM HTTP v1 scope. */
export function googleAssertion(sa:{client_email:string;private_key:string},nowSec:number){
 const head=b64url(JSON.stringify({alg:"RS256",typ:"JWT"}));
 const body=b64url(JSON.stringify({iss:sa.client_email,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:nowSec,exp:nowSec+3600}));
 const sig=createSign("RSA-SHA256").update(head+"."+body).sign(sa.private_key);
 return head+"."+body+"."+b64url(sig);
}
/** APNs provider token (ES256, raw r||s signature), valid up to 1 hour. */
export function apnsJwt(p8:string,keyId:string,teamId:string,nowSec:number){
 const head=b64url(JSON.stringify({alg:"ES256",kid:keyId}));
 const body=b64url(JSON.stringify({iss:teamId,iat:nowSec}));
 const sig=createSign("SHA256").update(head+"."+body).sign({key:createPrivateKey(p8),dsaEncoding:"ieee-p1363"});
 return head+"."+body+"."+b64url(sig);
}
export function parseServiceAccount(raw:string|undefined){
 try{const sa=JSON.parse(raw??"");if(typeof sa?.client_email!=="string"||!sa.client_email.includes('@')||typeof sa?.private_key!=="string"||typeof sa?.project_id!=="string"||!sa.project_id.trim())return null;
  // Validate the real private-key format before any queued notification is claimed.
  createPrivateKey(sa.private_key);
  return sa as {client_email:string;private_key:string;project_id:string};}catch{return null;}
}

export type ProviderOutcome={ok:boolean;retryable:boolean;invalidToken:boolean;error:string|null};
/** FCM v1: 404 UNREGISTERED / 400 on the token mean the device is gone; 429 and 5xx retry. */
export function classifyFcm(status:number,body:unknown):ProviderOutcome{
 if(status>=200&&status<300)return {ok:true,retryable:false,invalidToken:false,error:null};
 const code=(body as {error?:{status?:string;details?:{errorCode?:string}[]}})?.error;
 const detail=code?.details?.map(d=>d.errorCode).find(Boolean)??code?.status??"";
 const invalidToken=status===404||detail==="UNREGISTERED"||(status===400&&detail==="INVALID_ARGUMENT");
 return {ok:false,retryable:!invalidToken&&(status===429||status>=500),invalidToken,error:("FCM_"+status+(detail?"_"+detail:"")).slice(0,120)};
}
/** APNs: 410 or BadDeviceToken/Unregistered retire the token; 429 and 5xx retry. */
export function classifyApns(status:number,reason:string|null):ProviderOutcome{
 if(status===200)return {ok:true,retryable:false,invalidToken:false,error:null};
 const invalidToken=status===410||reason==="BadDeviceToken"||reason==="Unregistered"||reason==="DeviceTokenNotForTopic";
 return {ok:false,retryable:!invalidToken&&(status===429||status>=500),invalidToken,error:("APNS_"+status+(reason?"_"+reason:"")).slice(0,120)};
}
