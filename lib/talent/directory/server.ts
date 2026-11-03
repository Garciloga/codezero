import 'server-only';
import {createHmac,randomUUID} from 'node:crypto';
import {getServerUser} from '../../supabase-server';
import {createAdminSupabase} from '../../admin';
import {contactHash,normalizeEmail} from '../network/identity.ts';
import {grantConsent,withdrawConsent} from '../network/consent.ts';
import {invitationHash} from '../network/invitation.ts';
import {DIRECTORY_CONSENT_DAYS,DIRECTORY_CONSENT_VERSION,parseDirectoryInput,profileActive,
 type DirectoryProfile} from './model.ts';
type Admin=ReturnType<typeof createAdminSupabase>;
const ownFields='id,user_id,network_id,program_key,professional_name,skills,experience_level,discoverable,consent_version,consent_at,consent_expires_at,revoked_at';
async function verified(){
 if(process.env.TALENT_ENABLED!=='1')throw Error('TALENT_DISABLED');
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at||!normalizeEmail(user.email??''))throw Error('TALENT_FORBIDDEN');
 const db=createAdminSupabase();
 const {data:account,error}=await db.from('profiles').select('status').eq('id',user.id).maybeSingle();
 if(error||account?.status!=='active')throw Error('TALENT_FORBIDDEN');
 return {user,db,email:normalizeEmail(user.email!)!};
}
async function audit(db:Admin,user:string,id:string,action:'join'|'renew'|'revoke'){
 const r=await db.from('talent_directory_consent_events').insert({user_id:user,profile_id:id,action,policy_version:DIRECTORY_CONSENT_VERSION});
 if(r.error)throw Error('TALENT_AUDIT_FAILED');
}
/** Candidate-controlled first-party opt-in; user identity always from confirmed session. */
export async function registerDirectory(raw:unknown){
 const input=parseDirectoryInput(raw),{user,db,email}=await verified();
 const hash=contactHash(email);
 const suppression=await db.from('talent_network_suppression').select('contact_hash').eq('contact_hash',hash).maybeSingle();
 if(suppression.error)throw Error('TALENT_UNAVAILABLE');
 if(suppression.data)throw Error('TALENT_SUPPRESSED');
 const {data:found,error:findError}=await db.from('talent_network_candidates')
  .select('id,skills,consents,status').eq('email_hash',hash).limit(2);
 if(findError||((found??[]).length>1))throw Error('TALENT_IDENTITY_REVIEW_REQUIRED');
 const now=new Date(),deadline=new Date(now.getTime()+DIRECTORY_CONSENT_DAYS*86400000);
 let networkId:string;
 const evidence='Verified account, explicit directory opt-in '+DIRECTORY_CONSENT_VERSION;
 const permissions=['contact','talent_pool'] as const;
 const consents=permissions.map(p=>grantConsent(p,'consent',evidence,now,DIRECTORY_CONSENT_DAYS));
 const existing=found?.[0];
 if(existing){
  if(existing.status==='suppressed')throw Error('TALENT_SUPPRESSED');
  networkId=existing.id;
  const mergedSkills=[...new Set([...(existing.skills??[]),...input.skills])].slice(0,40);
  const r=await db.from('talent_network_candidates').update({
   skills:mergedSkills,consents:[...(Array.isArray(existing.consents)?existing.consents:[]),...consents],
   last_activity_at:now.toISOString()
  }).eq('id',networkId).neq('status','suppressed');
  if(r.error)throw Error('TALENT_UNAVAILABLE');
 }else{
  const source=await db.from('talent_network_sources').insert({
   kind:'self_opt_in',name:'Consentimiento directo verificado',origin:'verified_account_self_opt_in',
   legal_basis:'consent',evidence,owner:user.id,approved:true,
   expires_at:new Date(now.getTime()+365*86400000).toISOString()
  }).select('id').single();
  if(source.error||!source.data)throw Error('TALENT_UNAVAILABLE');
  const created=await db.from('talent_network_candidates').insert({
   display_name:input.professional_name,email_hash:hash,phone_hash:null,skills:input.skills,
   source:'self_opt_in',source_id:source.data.id,consents,status:'prospect',passive:false,alumni:false,
   last_activity_at:now.toISOString()
  }).select('id').single();
  if(created.error||!created.data)throw Error('TALENT_UNAVAILABLE');
  networkId=created.data.id;
 }
 const previous=await db.from('talent_directory_profiles').select('id').eq('user_id',user.id).eq('program_key',input.program_key).maybeSingle();
 if(previous.error)throw Error('TALENT_UNAVAILABLE');
 const saved=await db.from('talent_directory_profiles').upsert({
  user_id:user.id,network_id:networkId,program_key:input.program_key,
  professional_name:input.professional_name,skills:input.skills,experience_level:input.experience_level,
  discoverable:true,consent_version:DIRECTORY_CONSENT_VERSION,consent_at:now.toISOString(),
  consent_expires_at:deadline.toISOString(),revoked_at:null,updated_at:now.toISOString()
 },{onConflict:'user_id,program_key'}).select('id').single();
 if(saved.error||!saved.data)throw Error('TALENT_UNAVAILABLE');
 await audit(db,user.id,saved.data.id,previous.data?'renew':'join');
 return {ok:true,program_key:input.program_key,consent_expires_at:deadline.toISOString()};
}
/** Revocation stops directory discovery, staff requests and pending invitations.
    Historic legal records stay for audit; they are not republished. */
export async function revokeDirectory(programKey:string){
 const {user,db}=await verified();
 const row=await db.from('talent_directory_profiles').select(ownFields).eq('user_id',user.id).eq('program_key',programKey).maybeSingle();
 if(row.error||!row.data)throw Error('TALENT_NOT_FOUND');
 const profile=row.data as DirectoryProfile;
 const now=new Date().toISOString();
 const update=await db.from('talent_directory_profiles').update({discoverable:false,revoked_at:now,updated_at:now})
   .eq('id',profile.id).eq('user_id',user.id);
 if(update.error)throw Error('TALENT_UNAVAILABLE');
 const requests=await db.from('talent_directory_requests').select('id').eq('profile_id',profile.id).is('cancelled_at',null).limit(500);
 if(requests.error)throw Error('TALENT_UNAVAILABLE');
 const ids=(requests.data??[]).map(x=>x.id);
 if(ids.length){
  const cleared=await db.from('talent_directory_requests').update({cancelled_at:now}).in('id',ids);
  if(cleared.error)throw Error('TALENT_UNAVAILABLE');
  const canceled=await db.from('talent12_network_invitations').update({decision:'declined'}).in('request_id',ids).is('decision',null);
  if(canceled.error)throw Error('TALENT_UNAVAILABLE');
  // Existing pending token(s) become unusable after revocation.
  const token=await db.from('talent_network_candidates').update({invitation_token_hash:null,invitation_expires_at:null,status:'prospect'})
   .eq('id',profile.network_id).eq('status','invited');
  if(token.error)throw Error('TALENT_UNAVAILABLE');
 }
 const others=await db.from('talent_directory_profiles').select('id,discoverable,revoked_at,consent_at,consent_expires_at')
  .eq('user_id',user.id).eq('network_id',profile.network_id).neq('id',profile.id);
 if(others.error)throw Error('TALENT_UNAVAILABLE');
 if(!(others.data??[]).some(p=>profileActive(p))){
  const candidate=await db.from('talent_network_candidates').select('consents').eq('id',profile.network_id).single();
  if(candidate.error||!candidate.data)throw Error('TALENT_UNAVAILABLE');
  const withdrawn=withdrawConsent(candidate.data.consents??[],'all');
  const upd=await db.from('talent_network_candidates').update({consents:withdrawn}).eq('id',profile.network_id);
  if(upd.error)throw Error('TALENT_UNAVAILABLE');
  await db.from('talent_network_outreach_tasks').update({status:'cancelled'})
   .eq('candidate_id',profile.network_id).eq('status','pending');
 }
 await audit(db,user.id,profile.id,'revoke');
 return {ok:true};
}
export async function ownDirectory(){
 const {user,db}=await verified();
 const r=await db.from('talent_directory_profiles').select(ownFields).eq('user_id',user.id).order('created_at',{ascending:false}).limit(40);
 if(r.error)throw Error('TALENT_UNAVAILABLE');
 const profiles=(r.data??[]) as DirectoryProfile[];
 const ids=profiles.map(x=>x.id);
 const queue=ids.length?await db.from('talent_directory_requests')
  .select('id,organization_id,profile_id,network_id,vacancy_id,program_key,service,created_at,cancelled_at')
  .in('profile_id',ids).is('cancelled_at',null).order('created_at',{ascending:false}).limit(100):{data:[],error:null};
 if(queue.error)throw Error('TALENT_UNAVAILABLE');
 const rows=queue.data??[],requests=rows.map(x=>x.id);
 const invitations=requests.length?await db.from('talent12_network_invitations')
  .select('token_hash,network_id,organization_id,vacancy_id,request_id,created_by,expires_at,decision')
  .in('request_id',requests).limit(100):{data:[],error:null};
 if(invitations.error)throw Error('TALENT_UNAVAILABLE');
 const orgs=[...new Set(rows.map(x=>x.organization_id))];
 const companies=orgs.length?await db.from('organizations').select('id,name').in('id',orgs):{data:[],error:null};
 if(companies.error)throw Error('TALENT_UNAVAILABLE');
 const secret=process.env.TALENT_NETWORK_INVITATION_SECRET;
 const pending=rows.map(req=>{
  const invitation=(invitations.data??[]).find(i=>i.request_id===req.id&&i.organization_id===req.organization_id);
  let href:string|null=null;
  if(invitation&&!invitation.decision&&Date.parse(invitation.expires_at)>Date.now()&&secret&&secret.length>=32){
   const token=createHmac('sha256',secret)
    .update(JSON.stringify([invitation.organization_id,invitation.created_by,invitation.network_id,invitation.vacancy_id,invitation.request_id]))
    .digest('base64url').slice(0,32);
   if(invitationHash(token)===invitation.token_hash)href='/talento/invitacion?token='+encodeURIComponent(token);
  }
  return {id:req.id,company:(companies.data??[]).find(x=>x.id===req.organization_id)?.name??'Empresa verificada',
   program_key:req.program_key,service:req.service,status:invitation?.decision??(href?'invited':'in_review'),href};
 });
 return {profiles:profiles.map(({network_id:_network,...p})=>p),requests:pending,policy:DIRECTORY_CONSENT_VERSION};
}
