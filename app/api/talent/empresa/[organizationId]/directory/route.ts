import {randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {requireTalent} from '../../../../../../lib/talent/server/authz';
import {operationsEnabled} from '../../../../../../lib/talent/operations/workspace';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {hasConsent} from '../../../../../../lib/talent/network/consent.ts';
import {validProgram,profileActive,anonymousCard,DIRECTORY_SERVICES,
 type DirectoryProfile,type DirectoryService} from '../../../../../../lib/talent/directory/model.ts';
type Context={params:Promise<{organizationId:string}>};
const reply=(value:unknown,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}});
const admin=createAdminSupabase;
async function context(org:string,permission:'vacancies.read'|'vacancies.write'){
 if(!operationsEnabled()||!isUuid(org))throw Error('TALENT_DISABLED');
 const actor=await requireTalent(org,permission,'talent.pipeline');
 if(actor.role!=='owner'&&actor.role!=='recruiter')throw Error('TALENT_FORBIDDEN');
 const throttle=await consumeRateLimit('talent-dir-employer:'+actor.userId,60,3600);
 if(!throttle.allowed)throw Error('RATE_LIMITED');
 return actor;
}
function fail(e:unknown){const code=e instanceof Error?e.message:'TALENT_UNAVAILABLE';
 return reply({code},code==='TALENT_FORBIDDEN'?403:code==='TALENT_DISABLED'||code==='TALENT_NOT_FOUND'?404:code==='TALENT_INVALID_INPUT'?400:code==='RATE_LIMITED'?429:503);}
export async function GET(req:Request,{params}:Context){
 try{
  const {organizationId:org}=await params;
  await context(org,'vacancies.read');
  const program=new URL(req.url).searchParams.get('position');
  if(!validProgram(program))return reply({code:'TALENT_INVALID_INPUT'},400);
  const db=admin(),now=new Date().toISOString();
  const r=await db.from('talent_directory_profiles')
   .select('id,user_id,network_id,program_key,professional_name,skills,experience_level,discoverable,consent_at,consent_expires_at,revoked_at')
   .eq('program_key',program).eq('discoverable',true).gt('consent_expires_at',now).order('id').limit(100);
  if(r.error)throw Error('TALENT_UNAVAILABLE');
  const profiles=(r.data??[]).filter(profileActive) as DirectoryProfile[];
  const ids=profiles.map(p=>p.network_id);
  const network=ids.length?await db.from('talent_network_candidates').select('id,status,consents')
   .in('id',ids):{data:[],error:null};
  if(network.error)throw Error('TALENT_UNAVAILABLE');
  const active=new Set((network.data??[]).filter(c=>hasConsent(c as never,'talent_pool')&&hasConsent(c as never,'contact')).map(x=>x.id));
  const cards=profiles.filter(p=>active.has(p.network_id)).slice(0,40).map(anonymousCard);
  return reply({position:program,profiles:cards,has_more:profiles.length>40});
 }catch(e){return fail(e);}
}
export async function POST(req:Request,{params}:Context){
 const origin=new URL(req.url).origin;
 if(req.headers.get('origin')!==origin||req.headers.get('sec-fetch-site')==='cross-site')
  return reply({code:'TALENT_FORBIDDEN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'TALENT_INVALID_INPUT'},415);
 const raw=await req.text();if(raw.length>3000)return reply({code:'TALENT_INVALID_INPUT'},413);
 let input:Record<string,unknown>;
 try{input=JSON.parse(raw);if(!input||typeof input!=='object'||Array.isArray(input))throw Error();}
 catch{return reply({code:'TALENT_INVALID_INPUT'},400);}
 try{
  const {organizationId:org}=await params,ctx=await context(org,'vacancies.write');
  if(Object.keys(input).some(k=>!['profileId','clientId','vacancyId','service'].includes(k))
   ||![input.profileId,input.clientId,input.vacancyId].every(isUuid)
   ||!DIRECTORY_SERVICES.includes(input.service as DirectoryService))throw Error('TALENT_INVALID_INPUT');
  const db=admin();
  const [client,vacancy,profile]=await Promise.all([
   db.from('talent_clients').select('id,status,crm_account_id').eq('organization_id',org).eq('id',input.clientId).maybeSingle(),
   db.from('talent_vacancies').select('id,organization_id,client_id,status').eq('organization_id',org).eq('client_id',input.clientId).eq('id',input.vacancyId).maybeSingle(),
   db.from('talent_directory_profiles').select('id,user_id,network_id,program_key,professional_name,skills,experience_level,discoverable,consent_at,consent_expires_at,revoked_at').eq('id',input.profileId).maybeSingle()
  ]);
  if(client.error||vacancy.error||profile.error)throw Error('TALENT_UNAVAILABLE');
  if(!client.data||client.data.status!=='active'||!vacancy.data||vacancy.data.status!=='open'||!profile.data||!profileActive(profile.data))
   throw Error('TALENT_FORBIDDEN');
  const [permission,brief,network]=await Promise.all([
   db.from('talent02_permissions').select('can_operate').eq('organization_id',org).eq('account_id',client.data.crm_account_id).maybeSingle(),
   db.from('talent02_briefs').select('program_key,phase').eq('organization_id',org).eq('vacancy_id',input.vacancyId).maybeSingle(),
   db.from('talent_network_candidates').select('id,status,consents').eq('id',profile.data.network_id).maybeSingle()
  ]);
  if(permission.error||brief.error||network.error)throw Error('TALENT_UNAVAILABLE');
  if(permission.data?.can_operate!==true||brief.data?.phase!=='published'
   ||brief.data.program_key!==profile.data.program_key||!network.data
   ||!hasConsent(network.data as never,'talent_pool')||!hasConsent(network.data as never,'contact'))
   throw Error('TALENT_FORBIDDEN');
  // Companies can request an invitation, never enroll an applicant or read identity directly.
  const r=await db.from('talent_directory_requests').insert({
   id:randomUUID(),organization_id:org,client_id:input.clientId,vacancy_id:input.vacancyId,
   profile_id:input.profileId,network_id:profile.data.network_id,program_key:profile.data.program_key,
   requested_by:ctx.userId,service:input.service
  }).select('id').single();
  if(r.error){if(r.error.code==='23505')return reply({code:'TALENT_REQUEST_EXISTS'},409);throw Error('TALENT_UNAVAILABLE');}
  return reply({id:r.data.id,status:'in_review'},201);
 }catch(e){return fail(e);}
}
