import {createHmac,timingSafeEqual} from 'node:crypto';
import {demoCoordination,type DemoCoordination} from './organic-demo-coordination.ts';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const DEMO_RESPONSE_TTL_MS=48*60*60*1000;
export type DemoResponseChoice='accept'|'decline';
export type DemoResponseIntake={
 id:string;channel:string;contact_email:string|null;
 detail:Record<string,unknown>|null;
};
export function demoResponseEnabled(env:Record<string,string|undefined>){
 if(env.GARCILOGA_DEMO_RESPONSE_ENABLED!=='1'||(env.GARCILOGA_DEMO_RESPONSE_SECRET?.length??0)<32)return false;
 try{
  const url=new URL(env.NEXT_PUBLIC_APP_URL??'');
  return url.protocol==='https:'&&url.pathname==='/'&&!url.search&&!url.hash;
 }catch{return false;}
}
export function demoResponseValidIntake(row:DemoResponseIntake,now=Date.now()){
 if(!uuid.test(row.id)||row.channel!=='web'||row.detail?.request_type!=='demo'||!row.contact_email||
   !/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(row.contact_email))return false;
 const d=demoCoordination(row.detail);
 if(d.state!=='shared_manual'||!d.proposed_at||!d.updated_at||!Number.isFinite(Date.parse(d.updated_at)))return false;
 const acceptedAt=Date.parse(d.proposed_at),issuedAt=Date.parse(d.updated_at);
 return Number.isFinite(acceptedAt)&&acceptedAt>now+30*60_000 &&
  issuedAt<=now&&now-issuedAt<=DEMO_RESPONSE_TTL_MS &&
  issuedAt<acceptedAt;
}
export function demoResponseSignature(row:DemoResponseIntake,secret:string){
 const d=demoCoordination(row.detail);
 if(secret.length<32||!uuid.test(row.id)||!d.proposed_at||!d.updated_at||!row.contact_email)
  throw Error('INVALID_DEMO_SIGNATURE_INPUT');
 return createHmac('sha256',secret).update([
  'garciloga-demo-proposal-response:v1',
  row.id.toLowerCase(),row.contact_email.trim().toLowerCase(),
  d.proposed_at,d.updated_at,
 ].join('|')).digest('hex');
}
export function validDemoResponseToken(row:DemoResponseIntake,token:string,secret:string,now=Date.now()){
 if(!/^[a-f0-9]{64}$/i.test(token)||!demoResponseValidIntake(row,now))return false;
 try{
  const a=Buffer.from(token,'hex'),b=Buffer.from(demoResponseSignature(row,secret),'hex');
  return a.length===b.length&&timingSafeEqual(a,b);
 }catch{return false;}
}
export function demoResponseLink(row:DemoResponseIntake,env:Record<string,string|undefined>,now=Date.now()){
 if(!demoResponseEnabled(env)||!demoResponseValidIntake(row,now))return null;
 const url=new URL('/marketing/responder-demostracion',env.NEXT_PUBLIC_APP_URL);
 url.searchParams.set('intake',row.id);
 url.searchParams.set('token',demoResponseSignature(row,env.GARCILOGA_DEMO_RESPONSE_SECRET!));
 return url.toString();
}
/** Record preference only. The selected time is still NOT reserved in Calendar. */
export function applyDemoResponse(row:DemoResponseIntake,choice:DemoResponseChoice,now=new Date()):Record<string,unknown>|null{
 if(!demoResponseValidIntake(row,now.getTime())||!row.detail)return null;
 const previous=demoCoordination(row.detail);
 const next:DemoCoordination={
  ...previous,
  state:choice==='accept'?'accepted_link':'reviewing',
  proposed_at:choice==='accept'?previous.proposed_at:null,
  updated_at:now.toISOString(),
  history:[...previous.history.slice(-19),{
   from:'shared_manual',
   to:choice==='accept'?'accepted_link':'reviewing',
   at:now.toISOString(),
   actor:'prospect_link',
  }],
 };
 return {...row.detail,demo_coordination:{
  ...next,
  response:choice==='accept'?'accepted':'declined',
  responded_at:now.toISOString(),
  response_source:'signed_link',
  // A response is not a calendar event or confirmed booking.
  calendar_reference:null,
 }};
}
export function visibleDemoTime(row:DemoResponseIntake,now=Date.now()):string|null{
 if(!demoResponseValidIntake(row,now))return null;
 const when=demoCoordination(row.detail).proposed_at!;
 return new Intl.DateTimeFormat('es-MX',{
  timeZone:'America/Mexico_City',dateStyle:'full',timeStyle:'short',
 }).format(new Date(when));
}
