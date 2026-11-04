import {getServerUser} from '../../../../lib/supabase-server';
import publishedPositions from '../../../../lib/position-curricula/published.json' with {type:'json'};
import {createAdminSupabase} from '../../../../lib/admin';
import {ACTIVE_STATUSES,clean,MODES,parseBrief,validEmail,validSalary,validUUID} from '../../../../lib/talent/on-demand';
import {visibleOdProfiles} from '../../../../lib/talent/on-demand-consent';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export const runtime='nodejs';
export const dynamic='force-dynamic';
const response=(body:object,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
async function session(){
 const {data:{user},error}=await getServerUser();
 if(error||!user?.email_confirmed_at)return null;
 const db=createAdminSupabase();
 const profile=await db.from('profiles').select('status').eq('id',user.id).maybeSingle();
 return profile.error||profile.data?.status!=='active'?null:user;
}
const enabled=()=>process.env.TALENT_ON_DEMAND_ENABLED==='1';
function paymentMode(): 'test'|'live'|'none' {
 if(process.env.VERCEL_ENV==='production'){
  return process.env.TALENT_OD_STRIPE_LIVE_ENABLED==='1'&&
   process.env.TALENT_OD_LIVE_LEGAL_APPROVED==='1'&&
   process.env.TALENT_OD_LIVE_FINANCE_APPROVED==='1'&&
   process.env.TALENT_OD_LIVE_TAX_APPROVED==='1'&&
   /^(sk|rk)_live_[A-Za-z0-9]+$/.test(process.env.STRIPE_SECRET_KEY??'')&&
   /^whsec_[A-Za-z0-9]+$/.test(process.env.TALENT_OD_STRIPE_LIVE_WEBHOOK_SECRET??'')
    ?'live':'none';
 }
 return process.env.TALENT_OD_STRIPE_TEST_ENABLED==='1'?'test':'none';
}
const sameOrigin=(request:Request)=>request.headers.get('origin')===new URL(request.url).origin;
function dbError(){return response({code:'TALENT_OD_UNAVAILABLE'},503);}

export async function GET(){
 if(!enabled())return response({code:'TALENT_OD_NOT_ENABLED'},503);
 const mode=paymentMode();
 const user=await session();if(!user)return response({code:'AUTH_REQUIRED'},401);
 const db=createAdminSupabase();
 const account=await db.from('talent_od_accounts').select('*').eq('owner_user_id',user.id).maybeSingle();
 if(account.error)return dbError();
 if(!account.data)return response({account:null,requests:[],quotes:[],profiles:[],feedback:[],events:[],interviews:[],payments:[],testPaymentEnabled:mode==='test',paymentMode:mode});
 const requests=await db.from('talent_od_requests').select('*').eq('owner_user_id',user.id).order('submitted_at',{ascending:false}).limit(100);
 if(requests.error)return dbError();
 const ids=(requests.data??[]).map(r=>r.id);
 if(!ids.length)return response({account:account.data,requests:[],quotes:[],profiles:[],feedback:[],events:[],interviews:[],payments:[],testPaymentEnabled:mode==='test',paymentMode:mode});
 const testPaymentEnabled=mode==='test';
 const [quotes,profiles,feedback,events,interviews,payments]=await Promise.all([
  db.from('talent_od_quotes').select('*').in('request_id',ids),
  visibleOdProfiles(db,ids).catch(()=>null),
  db.from('talent_od_feedback').select('id,request_id,profile_id,decision,note,created_at').in('request_id',ids).eq('owner_user_id',user.id),
  db.from('talent_od_events').select('id,request_id,event_type,detail,created_at').in('request_id',ids).eq('visibility','client').order('created_at',{ascending:false}).limit(100),
  db.from('talent_od_interviews').select('id,request_id,profile_id,provider,meeting_url,start_at,end_at,status').in('request_id',ids).eq('owner_user_id',user.id).eq('status','scheduled').order('start_at',{ascending:true}).limit(200),
  mode!=='none'?db.from('talent_od_payments').select('request_id,purpose,net_cents,tax_cents,total_cents,currency,status,paid_at').in('request_id',ids).limit(100):Promise.resolve({data:[],error:null}),
 ]);
 if(quotes.error||profiles===null||feedback.error||events.error||interviews.error||payments.error)return dbError();
 // Consent revocation also hides interview links and history tied to a former profile.
  const visibleIds=new Set(profiles.map(p=>p.id));
  return response({account:account.data,requests:requests.data,quotes:quotes.data,profiles,
   feedback:(feedback.data??[]).filter(f=>visibleIds.has(f.profile_id)),
   events:events.data,
   interviews:(interviews.data??[]).filter(i=>visibleIds.has(i.profile_id)),payments:payments.data??[],testPaymentEnabled,paymentMode:mode});
}
export async function POST(request:Request){
 if(!enabled())return response({code:'TALENT_OD_NOT_ENABLED'},503);
 if(!sameOrigin(request))return response({code:'INVALID_ORIGIN'},403);
 const user=await session();if(!user)return response({code:'AUTH_REQUIRED'},401);
 const rate=await consumeRateLimit('talent-od-account:'+user.id,30,3600).catch(()=>null);
 if(!rate)return response({code:'RATE_UNAVAILABLE'},503);
 if(!rate.allowed)return response({code:'RATE_LIMITED'},429);
 const length=Number(request.headers.get('content-length')??'0');
 if(length>45000)return response({code:'REQUEST_TOO_LARGE'},413);
 let body:Record<string,unknown>;
 try{const raw=await request.text();if(raw.length>45000)return response({code:'REQUEST_TOO_LARGE'},413);body=JSON.parse(raw);if(!body||Array.isArray(body)||typeof body!=='object')throw Error();}catch{return response({code:'INVALID_JSON'},400);}
 const db=createAdminSupabase();
 const existing=await db.from('talent_od_accounts').select('*').eq('owner_user_id',user.id).maybeSingle();
 if(existing.error)return dbError();
 if(body.action==='register'){
  if(existing.data)return response({account:existing.data});
  if(body.authorized!==true||body.privacyAccepted!==true)return response({code:'CONSENT_REQUIRED'},400);
  const account={
   owner_user_id:user.id,company_name:clean(body.companyName),legal_name:clean(body.legalName,180),
   tax_id:clean(body.taxId,30),industry:clean(body.industry,120),company_size:clean(body.companySize,40),
   website:clean(body.website,250),country:clean(body.country,80)||'México',city:clean(body.city,120),
   contact_name:clean(body.contactName,140),contact_title:clean(body.contactTitle,120),
   contact_email:clean(body.contactEmail,254).toLowerCase(),contact_phone:clean(body.contactPhone,40),
   authorized_to_contract:true,
  };
  if(account.company_name.length<2||account.legal_name.length<2||account.contact_name.length<2||!validEmail(account.contact_email))return response({code:'INVALID_ACCOUNT'},400);
  // On Demand no asigna identidades por correo ingresado en formularios: solo el correo confirmado en Auth.
  if(account.contact_email!==user.email?.toLowerCase())return response({code:'CONTACT_EMAIL_MUST_MATCH_VERIFIED_ACCOUNT'},400);
  const saved=await db.from('talent_od_accounts').insert(account).select('id').single();
  if(saved.error)return response({code:saved.error.code==='23505'?'ACCOUNT_EXISTS':'TALENT_OD_UNAVAILABLE'},saved.error.code==='23505'?409:503);
  return response({id:saved.data.id},201);
 }
 if(!existing.data)return response({code:'ACCOUNT_REQUIRED'},409);
 if(!existing.data.authorized_to_contract)return response({code:'AUTHORITY_REQUIRED'},403);
 if(body.action==='request'){
  const service=body.service;
  if(typeof service!=='string'||!MODES.includes(service as typeof MODES[number]))return response({code:'INVALID_SERVICE'},400);
  if(service==='talent_per_use'&&paymentMode()==='none')return response({code:'PAID_SERVICE_NOT_ENABLED'},409);
  if(!validUUID(body.requestKey))return response({code:'INVALID_REQUEST_KEY'},400);
  const prior=await db.from('talent_od_requests').select('id').eq('owner_user_id',user.id).eq('request_key',body.requestKey).maybeSingle();
  if(prior.error)return dbError();if(prior.data)return response({id:prior.data.id,idempotent:true});
  const brief=parseBrief(body.brief);
  const position=clean(body.positionTitle,160);
  const officialPosition=publishedPositions.find(p=>p.title===position);
  const min=body.salaryMin,max=body.salaryMax;
  const openings=Number(body.openings);
  const confidentiality=body.confidentiality;
  if(!brief||!officialPosition||!validSalary(min,max)||!Number.isInteger(openings)||openings!==1||
   !['public','confidential','strict'].includes(String(confidentiality))||body.introAccepted!==true)
   return response({code:'INVALID_BRIEF'},400);
  const count=await db.from('talent_od_requests').select('id',{count:'exact',head:true}).eq('owner_user_id',user.id).in('status',ACTIVE_STATUSES);
  if(count.error)return dbError();
  if((count.count??0)>=2)return response({code:'TALENT_OD_TWO_ACTIVE_LIMIT'},409);
  const saved=await db.from('talent_od_requests').insert({
   account_id:existing.data.id,owner_user_id:user.id,request_key:body.requestKey,
   service,position_title:officialPosition.title,openings,confidentiality,
   salary_min:Number(min),salary_max:Number(max),salary_currency:'MXN',brief
  }).select('id').single();
  if(saved.error)return response({code:saved.error.code==='23505'?'DUPLICATE_REQUEST':'TALENT_OD_UNAVAILABLE'},saved.error.code==='23505'?409:503);
  await db.from('talent_od_events').insert({request_id:saved.data.id,event_type:'request_submitted',detail:'Solicitud recibida para revisión de viabilidad',actor_id:user.id});
  return response({id:saved.data.id},201);
 }
 if(body.action==='accept_quote'){
  if(!validUUID(body.requestId)||!validUUID(body.quoteId)||body.agreed!==true||
     typeof body.quoteHash!=='string'||!/^[a-f0-9]{64}$/.test(body.quoteHash))
     return response({code:'INVALID_ACCEPTANCE'},400);
  const {data,error}=await db.rpc('talent_od_accept_quote_secure_v1',{
   p_request:body.requestId,p_quote:body.quoteId,p_actor:user.id,p_expected_hash:body.quoteHash
  });
  if(error)return response({code:'QUOTE_UNAVAILABLE'},409);
  return response({accepted:data===true});
 }
 if(body.action==='feedback'){
  if(!validUUID(body.requestId)||!validUUID(body.profileId)||!['interview','advance','decline'].includes(String(body.decision)))return response({code:'INVALID_FEEDBACK'},400);
  const note=clean(body.note,2000);
  const own=await db.from('talent_od_requests').select('id,status').eq('id',body.requestId).eq('owner_user_id',user.id).maybeSingle();
  if(own.error)return dbError();
  if(!own.data||!['shortlist','interviews','sourcing','hired'].includes(own.data.status))return response({code:'REQUEST_UNAVAILABLE'},403);
  const eligible=await visibleOdProfiles(db,[body.requestId]).catch(()=>null);
  if(eligible===null)return dbError();
  if(!eligible.some(p=>p.id===body.profileId))return response({code:'PROFILE_CONSENT_WITHDRAWN'},409);
  const added=await db.from('talent_od_feedback').insert({owner_user_id:user.id,request_id:body.requestId,profile_id:body.profileId,decision:body.decision,note}).select('id').single();
  if(added.error)return dbError();
  await db.from('talent_od_events').insert({request_id:body.requestId,event_type:'candidate_feedback',detail:'El cliente respondió sobre un perfil presentado',visibility:'internal',actor_id:user.id});
  return response({id:added.data.id},201);
 }
 return response({code:'UNKNOWN_ACTION'},400);
}
