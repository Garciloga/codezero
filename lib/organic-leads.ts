import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {boundedForm} from './bounded-form.ts';

/** Public inquiry: independent of Talent's retired preview intake. No client-held credentials. */
export const ORGANIC_CONSENT_VERSION='garciloga-public-interest-2026-11-06';
export const ORGANIC_PRODUCTS=['workforce','time_off','development','prisma','talent','enterprise','general'] as const;
export type OrganicProduct=(typeof ORGANIC_PRODUCTS)[number];
export const ORGANIC_SEATS=['1-4','5-10','11-30','31-100','101+','unknown'] as const;
export const ORGANIC_REQUEST_TYPES=['information','demo'] as const;
export const ORGANIC_CONTACT_HORIZONS=['flexible','soon','this_month'] as const;
export type OrganicRequestType=(typeof ORGANIC_REQUEST_TYPES)[number];
export type OrganicContactHorizon=(typeof ORGANIC_CONTACT_HORIZONS)[number];
export type OrganicLead={company:string;name:string;email:string;product:OrganicProduct;seats:(typeof ORGANIC_SEATS)[number];source:string|null;marketing:boolean;requestType:OrganicRequestType;contactHorizon:OrganicContactHorizon};

export function organicLeadReady(env:Record<string,string|undefined>):boolean{
  const secret=env.GARCILOGA_LEAD_FORM_SECRET;
  if(env.GARCILOGA_LEAD_CAPTURE_ENABLED!=='1'||env.GARCILOGA_OPERATIONS_ENABLED!=='1'||
    !secret||secret.length<32||!env.GARCILOGA_LEAD_CRM_ACTOR_ID ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(env.GARCILOGA_LEAD_CRM_ACTOR_ID)||
    !env.NEXT_PUBLIC_SUPABASE_URL||!env.SUPABASE_SECRET_KEY||!env.GARCILOGA_LEAD_ORIGIN)return false;
  try{
    const url=new URL(env.GARCILOGA_LEAD_ORIGIN);
    const local=env.NODE_ENV!=='production' && (url.hostname==='localhost'||url.hostname==='127.0.0.1'||url.hostname==='qa.local');
    return (url.protocol==='https:'||local&&url.protocol==='http:')&&url.origin===env.GARCILOGA_LEAD_ORIGIN;
  }catch{return false;}
}

const digest=(value:string,secret:string)=>createHmac('sha256',secret).update(value).digest('hex');
export function organicFormToken(secret:string,now=Date.now()){
  const data=`${now}.${randomUUID()}`;
  return `${data}.${digest(data,secret)}`;
}
export function validOrganicToken(token:string,secret:string,now=Date.now()){
  if(!/^\d{13}\.[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token))return false;
  const [timestamp,nonce,signature]=token.split('.');
  const issued=Number(timestamp),age=now-issued;
  if(!Number.isSafeInteger(issued)||age<2000||age>30*60*1000||
     Math.floor(issued/3600000)!==Math.floor(now/3600000))return false;
  return timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(digest(`${timestamp}.${nonce}`,secret),'hex'));
}
export function parseOrganicLead(form:FormData):OrganicLead|null{
  const get=(key:string)=>typeof form.get(key)==='string'?String(form.get(key)).trim():'';
  const company=get('company'),name=get('name'),email=get('email').toLowerCase(),
    product=get('product'),seats=get('seats'),source=get('source'),requestType=get('requestType')||'information',contactHorizon=get('contactHorizon')||'flexible';
  if(company.length<2||company.length>160||name.length<2||name.length>120||email.length>200||
    !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(email)||
    !ORGANIC_PRODUCTS.includes(product as OrganicProduct)||!ORGANIC_SEATS.includes(seats as OrganicLead['seats'])||
    !ORGANIC_REQUEST_TYPES.includes(requestType as OrganicRequestType)||!ORGANIC_CONTACT_HORIZONS.includes(contactHorizon as OrganicContactHorizon)||
    !/^[a-z0-9_-]{0,60}$/i.test(source)||
    get('consent')!=='yes'||get('consentVersion')!==ORGANIC_CONSENT_VERSION||
    /[\u0000-\u001f\u007f]/.test(company+name+email))return null;
  return {company,name,email,product:product as OrganicProduct,seats:seats as OrganicLead['seats'],
    source:source||null,marketing:get('marketing')==='yes',requestType:requestType as OrganicRequestType,contactHorizon:contactHorizon as OrganicContactHorizon};
}
/** Deterministic request routing, not an AI prediction or sales-performance score. */
export function routeOrganicLead(lead:Pick<OrganicLead,'product'|'seats'>){
  const route=lead.product==='talent'?'talent':
    lead.product==='prisma'||lead.product==='development'?'learning':
    lead.product==='general'?'discovery':'enterprise';
  const bucket=lead.seats==='unknown'?'unqualified':
    lead.seats==='1-4'?'micro':lead.seats==='5-10'?'small':
    lead.seats==='11-30'?'growing':lead.seats==='31-100'?'medium':'large';
  return {route,bucket,version:'rules_v1'} as const;
}
export function organicLeadCapture(lead:OrganicLead,when=new Date()){
  return {channel:'web',origin:'/contact',company:lead.company,name:lead.name,email:lead.email,phone:null,
    product:lead.product,detail:{seats:lead.seats,source:lead.source,request_type:lead.requestType,contact_horizon:lead.contactHorizon,qualification:routeOrganicLead(lead),privacy_consent:ORGANIC_CONSENT_VERSION,
      consent_at:when.toISOString(),marketing_opt_in:lead.marketing}};
}
/** Transactional acknowledgement copy only; never promises a meeting or sends marketing. */
export function organicAcknowledgement(lead:OrganicLead,appUrl:string){
 const app=new URL(appUrl);
 if(app.protocol!=='https:'&&app.hostname!=='localhost')throw Error('INVALID_APP_URL');
 const clean=(v:string)=>v.split(/\r|\n|\\+[rn]/)[0].replace(/[\u0000-\u001f\u007f]+/g,' ').trim().slice(0,120);
 const product:Record<OrganicProduct,string>={
  workforce:'asistencia y control de tiempo',time_off:'vacaciones y ausencias',
  development:'desarrollo de equipos',prisma:'PRISMA y práctica de decisiones',
  talent:'Garciloga Talent',enterprise:'la suite empresarial',general:'Garciloga'};
 const name=clean(lead.name).split(/\s+/)[0]||'';
 const body=[
  `Hola${name?' '+name:''},`,
  '',
  `Recibimos tu solicitud sobre ${product[lead.product]}.`,
  'Puedes consultar nuestra información y opciones actuales directamente en el sitio oficial:',
  new URL('/planes',app.origin).toString(),
  '',
  'La disponibilidad de funciones, condiciones y precios se confirma en los canales oficiales. Este correo no constituye una reserva ni un contrato.',
  'Este mensaje confirma tu solicitud. No es una suscripción a comunicaciones publicitarias.',
  '',
  'Garciloga',
 ].join('\n');
 return {subject:'Garciloga · recibimos tu solicitud',text:body};
}
export interface OrganicDeps{
 env:Record<string,string|undefined>;
 consume:(bucket:string,limit:number,seconds:number)=>Promise<boolean>;
 save:(lead:OrganicLead,dedupeKey:string)=>Promise<unknown>;
 now?:()=>number;
}
export async function handleOrganicLead(req:Request,deps:OrganicDeps):Promise<Response>{
 const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
 const reply=(status:number,code:string)=>Response.json({code},{status,headers});
 if(!organicLeadReady(deps.env))return reply(404,'disabled');
 if(req.headers.get('origin')!==deps.env.GARCILOGA_LEAD_ORIGIN||
    req.headers.get('sec-fetch-site')==='cross-site')return reply(403,'forbidden');
 const ct=req.headers.get('content-type')??'';
 if(!ct.startsWith('application/x-www-form-urlencoded')&&!ct.startsWith('multipart/form-data'))return reply(415,'invalid');
 let form:FormData;try{form=await boundedForm(req,8192);}catch{return reply(413,'invalid');}
 if([...new Set(form.keys())].some(k=>form.getAll(k).length!==1||typeof form.get(k)!=='string')||
    form.get('website'))return reply(400,'invalid');
 const now=(deps.now??Date.now)(),secret=deps.env.GARCILOGA_LEAD_FORM_SECRET!,token=String(form.get('token')??'');
 if(!validOrganicToken(token,secret,now))return reply(400,'expired');
 const lead=parseOrganicLead(form);if(!lead)return reply(422,'invalid');
 try{
   if(!await deps.consume('organic-lead:global',100,3600)||
      !await deps.consume('organic-lead:email:'+digest(lead.email,secret),3,3600))return reply(429,'rate');
   await deps.save(lead,'web:'+digest(token,secret));
   return reply(201,'saved');
 }catch{return reply(503,'unavailable');}
}
