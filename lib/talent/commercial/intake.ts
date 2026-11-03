import {createHmac, randomUUID, timingSafeEqual} from 'node:crypto';
import {boundedForm} from '../../bounded-form.ts';
import {commercialPreviewEnabled, parseLead, type Lead} from './policy.ts';

export function formToken(secret:string, now=Date.now()) {
  const payload=`${now}.${randomUUID()}`;
  return `${payload}.${createHmac('sha256',secret).update(payload).digest('hex')}`;
}
export function validFormToken(token:string, secret:string, now=Date.now()) {
  if(!/^\d{13}\.[0-9a-f-]{36}\.[0-9a-f]{64}$/.test(token)) return false;
  const [issued,id,signature]=token.split('.'), age=now-Number(issued);
  if(age<2000 || age>30*60*1000) return false;
  // The existing distributed limiter uses fixed hourly buckets. A token must
  // never cross that boundary, otherwise replay could claim a fresh bucket.
  if(Math.floor(now/3600000)!==Math.floor(Number(issued)/3600000))return false;
  const expected=createHmac('sha256',secret).update(`${issued}.${id}`).digest();
  return timingSafeEqual(Buffer.from(signature,'hex'),expected);
}
export interface IntakeDependencies {
  env:Record<string,string|undefined>;
  consume:(bucket:string,limit:number,seconds:number)=>Promise<boolean>;
  /** Idempotent by dedupeKey: a technical retry returns the original intake. */
  save:(lead:Lead,dedupeKey:string)=>Promise<unknown>;
  now?:()=>number;
}
/** Dependencies allow the exact HTTP handler to be exercised against disposable QA DB. */
export async function handleIntake(req:Request, deps:IntakeDependencies):Promise<Response> {
  const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'};
  const reply=(status:number,code:string)=>Response.json({code},{status,headers});
  if(!commercialPreviewEnabled(deps.env))return reply(404,'disabled');
  const secret=deps.env.TALENT_COMMERCIAL_FORM_SECRET;
  if(!secret || secret.length<32 || !deps.env.TALENT_COMMERCIAL_ORIGIN || !deps.env.TALENT_COMMERCIAL_CRM_ACTOR_ID || deps.env.GARCILOGA_OPERATIONS_ENABLED!=='1' || deps.env.TALENT_COMMERCIAL_INTAKE_APPROVED!=='1')return reply(503,'unavailable');
  // Explicit deployment origin: Next can normalize req.url behind a proxy.
  // Never trust forwarded host/proto supplied by the caller for this check.
  if(req.headers.get('origin')!==deps.env.TALENT_COMMERCIAL_ORIGIN || req.headers.get('sec-fetch-site')==='cross-site')return reply(403,'forbidden');
  if(!req.headers.get('content-type')?.startsWith('application/x-www-form-urlencoded') && !req.headers.get('content-type')?.startsWith('multipart/form-data;'))return reply(415,'invalid');
  let form:FormData;
  try{form=await boundedForm(req,8192);}catch{return reply(413,'invalid');}
  // Reject duplicate scalar fields, files, and the bot trap without touching storage.
  if([...new Set(form.keys())].some(key=>form.getAll(key).length!==1 || typeof form.get(key)!=='string') || form.get('website'))return reply(400,'invalid');
  const now=(deps.now??Date.now)(), token=String(form.get('token')??'');
  if(!validFormToken(token,secret,now))return reply(400,'expired');
  const lead=parseLead(form);if(!lead)return reply(422,'invalid');
  const hash=(v:string)=>createHmac('sha256',secret).update(v).digest('hex');
  try {
    // Global cap prevents email rotation abuse; email bucket contains no raw PII.
    if(!await deps.consume('talent-commercial:global',100,3600) ||
      !await deps.consume('talent-commercial:email:'+hash(lead.email),3,3600))return reply(429,'rate');
    // One signed token = one intake. The CRM RPC serializes on this key, so a
    // replayed or parallel retry returns the original prospect instead of a copy.
    await deps.save(lead,'talent_commercial:'+hash(token).slice(0,64));
    return reply(201,'saved');
  }catch{return reply(503,'unavailable');}
}
