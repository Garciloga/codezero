import {createHash} from 'node:crypto';
import {getServerUser} from '../../../../../lib/supabase-server';
import {createAdminSupabase,requireOwner} from '../../../../../lib/admin';
import {clean,validUUID} from '../../../../../lib/talent/on-demand';
import {parseTalentRubric,scoreTalentCandidate} from '../../../../../lib/talent/on-demand-scoring';
import {parseTalentInterview} from '../../../../../lib/talent/on-demand-interviews';
import {visibleOdProfiles,consentedOdInvitations} from '../../../../../lib/talent/on-demand-consent';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {supportSession} from '../../../../../lib/support-session';
export const runtime='nodejs';
export const dynamic='force-dynamic';
const respond=(value:object,status=200)=>Response.json(value,{status,headers:{'Cache-Control':'no-store'}});
const sameOrigin=(request:Request)=>request.headers.get('origin')===new URL(request.url).origin;
async function ownerSession(){
 const {data:{user}}=await getServerUser();
 if(!user?.email_confirmed_at)return null;
 try{await requireOwner(user.id);if(await supportSession())return null;return user;}catch{return null;}
}
export async function GET(){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return respond({code:'NOT_ENABLED'},503);
 const user=await ownerSession();if(!user)return respond({code:'FORBIDDEN'},403);
 const db=createAdminSupabase();
 const requests=await db.from('talent_od_requests')
 .select('id,account_id,service,position_title,openings,status,confidentiality,salary_min,salary_max,brief,scorecard,submitted_at,accepted_at,target_at')
 .order('submitted_at',{ascending:false}).limit(100);
 if(requests.error)return respond({code:'UNAVAILABLE'},503);
 const ids=(requests.data??[]).map(r=>r.id);
 const accounts=await db.from('talent_od_accounts').select('id,company_name,contact_name,contact_email,contact_phone,industry,legal_name').limit(100);
 if(accounts.error)return respond({code:'UNAVAILABLE'},503);
 if(!ids.length)return respond({requests:[],accounts:accounts.data,quotes:[],profiles:[],placements:[],interviews:[],payments:[],evaluationSummary:[]});
 const [quotes,profiles,placements,interviews,payments,assessmentInvites,assessmentResponses,assessmentReviews]=await Promise.all([
  db.from('talent_od_quotes').select('*').in('request_id',ids),
  db.from('talent_od_profiles').select('id,request_id,display_code,professional_summary,match_score,shared_at,withdrawn_at').in('request_id',ids),
  db.from('talent_od_placements').select('*').in('request_id',ids),
  db.from('talent_od_interviews').select('id,request_id,profile_id,provider,meeting_url,start_at,end_at,status,owner_note,created_at').in('request_id',ids).order('start_at',{ascending:true}).limit(500),
  db.from('talent_od_payments').select('request_id,purpose,stripe_mode,status,net_cents,tax_cents,total_cents,currency,paid_at').in('request_id',ids).limit(100),
  db.from('talent_od_evaluation_invites').select('id,request_id,status,consent_expires_at,revoked_at').in('request_id',ids).limit(1000),
  db.from('talent_od_evaluation_responses').select('id,request_id,invite_id').in('request_id',ids).limit(1000),
  db.from('talent_od_evaluation_reviews').select('id,request_id,response_id').in('request_id',ids).limit(1000),
 ]);
 if([quotes,profiles,placements,interviews,payments,assessmentInvites,assessmentResponses,assessmentReviews]
  .some(x=>x.error))return respond({code:'UNAVAILABLE'},503);
 const evaluationSummary=ids.map(requestId=>{
  const invitations=(assessmentInvites.data??[]).filter(i=>i.request_id===requestId);
  const visible=new Set(invitations.filter(i=>i.status==='accepted'&&!i.revoked_at&&
   !!i.consent_expires_at&&Date.parse(i.consent_expires_at)>Date.now()).map(i=>i.id));
  const answers=(assessmentResponses.data??[]).filter(r=>r.request_id===requestId&&visible.has(r.invite_id));
  const answerIds=new Set(answers.map(r=>r.id));
  return {requestId,invited:invitations.length,
   authorized:visible.size,responses:answers.length,
   reviewed:(assessmentReviews.data??[]).filter(r=>r.request_id===requestId&&answerIds.has(r.response_id)).length};
 });
 return respond({requests:requests.data,accounts:accounts.data,quotes:quotes.data,
  profiles:profiles.data,placements:placements.data,interviews:interviews.data,
  payments:payments.data,evaluationSummary});
}
export async function POST(request:Request){
 if(process.env.TALENT_ON_DEMAND_ENABLED!=='1')return respond({code:'NOT_ENABLED'},503);
 if(!sameOrigin(request))return respond({code:'INVALID_ORIGIN'},403);
 const user=await ownerSession();if(!user)return respond({code:'FORBIDDEN'},403);
 const rate=await consumeRateLimit('talent-od-owner:'+user.id,90,3600).catch(()=>null);
 if(!rate)return respond({code:'RATE_UNAVAILABLE'},503);
 if(!rate.allowed)return respond({code:'RATE_LIMITED'},429);
 let body:Record<string,unknown>;
 try{const raw=await request.text();if(raw.length>16000)throw Error();body=JSON.parse(raw);if(!body||typeof body!=='object'||Array.isArray(body))throw Error();}catch{return respond({code:'INVALID_JSON'},400);}
 if(!validUUID(body.requestId))return respond({code:'INVALID_REQUEST'},400);
 const db=createAdminSupabase();
 const existing=await db.from('talent_od_requests').select('id,status,service,owner_user_id,scorecard,salary_min,salary_max').eq('id',body.requestId).maybeSingle();
 if(existing.error)return respond({code:'UNAVAILABLE'},503);if(!existing.data)return respond({code:'NOT_FOUND'},404);
 const item=existing.data;
 if(body.action==='schedule_interview'){
  if(!['shortlist','interviews'].includes(item.status)||!validUUID(body.profileId))
   return respond({code:'INVALID_INTERVIEW_STAGE'},409);
  const details=parseTalentInterview({provider:body.provider,meetingUrl:body.meetingUrl,
   startAt:body.startAt,endAt:body.endAt,note:body.note??''});
  if(!details)return respond({code:'INVALID_INTERVIEW_LINK_OR_TIME'},400);
  const visible=await visibleOdProfiles(db,[item.id]).catch(()=>null);
  if(!visible)return respond({code:'CONSENT_UNAVAILABLE'},503);
  if(!visible.some(p=>p.id===body.profileId))return respond({code:'CONSENT_REQUIRED_OR_WITHDRAWN'},409);
  const created=await db.from('talent_od_interviews').insert({
   ...details,request_id:item.id,profile_id:body.profileId,
   owner_user_id:item.owner_user_id,created_by:user.id
  }).select('id').single();
  if(created.error)return respond({code:'INTERVIEW_NOT_SCHEDULED'},503);
  await db.from('talent_od_events').insert({
   request_id:item.id,event_type:'interview_scheduled',
   detail:'Se registró una entrevista virtual con un perfil autorizado',
   visibility:'client',actor_id:user.id
  });
  return respond({interviewId:created.data.id},201);
 }
 if(body.action==='scorecard'){
  if(!['accepted','sourcing'].includes(item.status))return respond({code:'INVALID_STAGE'},409);
  const rubric=parseTalentRubric(body.rubric);
  if(!rubric)return respond({code:'INVALID_RUBRIC'},400);
  const profiles=await db.from('talent_od_profiles').select('id',{head:true,count:'exact'}).eq('request_id',item.id);
  if(profiles.error)return respond({code:'UNAVAILABLE'},503);
  if((profiles.count??0)>0)return respond({code:'RUBRIC_LOCKED_AFTER_PRESENTATION'},409);
  const saved=await db.from('talent_od_requests').update({scorecard:rubric,updated_at:new Date().toISOString()}).eq('id',item.id).in('status',['accepted','sourcing']).select('id').maybeSingle();
  if(saved.error||!saved.data)return respond({code:'STATE_CONFLICT'},409);
  await db.from('talent_od_events').insert({request_id:item.id,event_type:'scorecard_set',detail:'Rúbrica de evaluación ponderada definida',visibility:'internal',actor_id:user.id});
  return respond({scorecard:rubric});
 }
 if(body.action==='quote'){
  if(!['submitted','reviewing','quoted'].includes(item.status))return respond({code:'INVALID_STAGE'},409);
  const model=item.service==='headhunting_success'?'success_percentage':'fixed_per_use';
  const percent=Number(body.percentage),amount=Number(body.amountCents);
  if(model==='success_percentage'&&(!Number.isFinite(percent)||percent<1||percent>40))return respond({code:'INVALID_FEE'},400);
  if(model==='fixed_per_use'&&(!Number.isSafeInteger(amount)||amount<1||amount>100000000))return respond({code:'INVALID_FEE'},400);
  const days=Number(body.deliveryDays),minimum=Number(body.minProfiles),maximum=Number(body.maxProfiles);
  const guarantee=Number(body.guaranteeDays);
  if(!Number.isInteger(days)||days<1||days>180||!Number.isInteger(minimum)||minimum<0||minimum>10||
   !Number.isInteger(maximum)||maximum<minimum||maximum>10||!Number.isInteger(guarantee)||guarantee<0||guarantee>180)
   return respond({code:'INVALID_TERMS'},400);
  if(item.service==='headhunting_success'&&(days!==30||minimum!==3||maximum!==5))
   return respond({code:'HEADHUNTING_COMMITMENT_MUST_BE_30_DAYS_AND_3_TO_5_PROFILES'},400);
  const terms={
   request_id:item.id,model,percentage:model==='success_percentage'?percent:null,
   amount_cents:model==='fixed_per_use'?amount:null,currency:'MXN',
   delivery_days:days,target_profiles_min:minimum,target_profiles_max:maximum,
   replacement_guarantee_days:guarantee,special_terms:clean(body.specialTerms,3500),
   state:'offered',offered_at:new Date().toISOString(),
  };
  const quote_hash=createHash('sha256').update(JSON.stringify([
   item.id,terms.model,terms.percentage,terms.amount_cents,terms.currency,
   terms.delivery_days,terms.target_profiles_min,terms.target_profiles_max,
   terms.replacement_guarantee_days,terms.special_terms
  ])).digest('hex');
  const previous=await db.from('talent_od_quotes').select('id,state').eq('request_id',item.id).maybeSingle();
  if(previous.error)return respond({code:'UNAVAILABLE'},503);
  if(previous.data?.state==='accepted')return respond({code:'ALREADY_ACCEPTED'},409);
  const saved=previous.data?
   await db.from('talent_od_quotes').update({...terms,quote_hash}).eq('id',previous.data.id).select('id').single():
   await db.from('talent_od_quotes').insert({...terms,quote_hash}).select('id').single();
  if(saved.error)return respond({code:'UNAVAILABLE'},503);
  const changed=await db.from('talent_od_requests').update({status:'quoted',updated_at:new Date().toISOString()}).eq('id',item.id).in('status',['submitted','reviewing','quoted']);
  if(changed.error)return respond({code:'UNAVAILABLE'},503);
  await db.from('talent_od_events').insert({request_id:item.id,event_type:'quote_offered',detail:'Cotización y condiciones disponibles para revisión',actor_id:user.id});
  return respond({quoteId:saved.data.id});
 }
 if(body.action==='stage'){
  const transitions:Record<string,string[]>={submitted:['reviewing','canceled'],reviewing:['canceled','closed'],accepted:['sourcing','closed'],sourcing:['shortlist','closed'],shortlist:['interviews','closed'],interviews:['shortlist','closed'],hired:['closed']};
  if(!transitions[item.status]?.includes(String(body.status)))return respond({code:'INVALID_TRANSITION'},409);
  const next=String(body.status);
  const now=new Date(),starting=item.status==='accepted'&&next==='sourcing';
  const deadline=starting&&item.service==='headhunting_success'
   ?new Date(now.getTime()+30*86400000).toISOString():null;
  const changed=await db.from('talent_od_requests').update({
   status:next,updated_at:now.toISOString(),
   ...(starting?{started_at:now.toISOString(),target_at:deadline}:{})
  }).eq('id',item.id).eq('status',item.status).select('id').maybeSingle();
  if(changed.error||!changed.data)return respond({code:'STATE_CONFLICT'},409);
  await db.from('talent_od_events').insert({request_id:item.id,event_type:'status_changed',detail:'Nuevo estado: '+next,actor_id:user.id});
  return respond({status:next});
 }
 if(body.action==='present'){
  if(!['sourcing','shortlist','interviews'].includes(item.status))return respond({code:'INVALID_STAGE'},409);
  const code=clean(body.displayCode,80),summary=clean(body.summary,2500);
  if(!validUUID(body.invitationId))return respond({code:'VERIFIED_INVITATION_REQUIRED'},400);
  const approvals=await consentedOdInvitations(db,[item.id]).catch(()=>null);
  if(!approvals)return respond({code:'CONSENT_UNAVAILABLE'},503);
  const approval=approvals.get(body.invitationId);
  if(!approval)return respond({code:'CONSENT_REQUIRED_OR_WITHDRAWN'},409);
  const rubric=parseTalentRubric(item.scorecard);
  const scored=rubric?scoreTalentCandidate(rubric,body.ratings):null;
  if(code.length<2||summary.length<30||!scored)
   return respond({code:'INVALID_PROFILE_CONSENT_OR_SCORECARD'},400);
  const count=await db.from('talent_od_profiles').select('id',{head:true,count:'exact'}).eq('request_id',item.id);
  if(count.error)return respond({code:'UNAVAILABLE'},503);
  if(item.service==='headhunting_success'&&(count.count??0)>=5)return respond({code:'PROFILE_TARGET_MAX_REACHED'},409);
  const saved=await db.from('talent_od_profiles').insert({
   request_id:item.id,invitation_id:body.invitationId,
   display_code:code,professional_summary:summary,
   competency_summary:{items:scored.evidence,method:'weighted-evidence-v1'},
   consent_reference:'verified-invitation:'+body.invitationId,
   consent_verified_at:approval.acceptedAt,match_score:scored.weighted,
  }).select('id').single();
  if(saved.error)return respond({code:'PROFILE_NOT_SAVED'},409);
  await db.from('talent_od_requests').update({status:'shortlist',updated_at:new Date().toISOString()}).eq('id',item.id).in('status',['sourcing','shortlist','interviews']);
  await db.from('talent_od_events').insert({request_id:item.id,event_type:'profile_shared',detail:'Nuevo perfil autorizado disponible para evaluación',actor_id:user.id});
  return respond({profileId:saved.data.id,weightedScore:scored.weighted},201);
 }
 if(body.action==='hire'){
  if(!['shortlist','interviews'].includes(item.status)||!validUUID(body.profileId)||typeof body.startDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(body.startDate))
   return respond({code:'INVALID_HIRE'},400);
  if(item.service!=='headhunting_success')return respond({code:'HEADHUNTING_ONLY'},409);
  const visible=await visibleOdProfiles(db,[item.id]).catch(()=>null);
  if(!visible)return respond({code:'CONSENT_UNAVAILABLE'},503);
  if(!visible.some(p=>p.id===body.profileId))return respond({code:'CONSENT_REQUIRED_OR_WITHDRAWN'},409);
  const proof=clean(body.hireEvidence,1500);
  const gross=typeof body.monthlyGross==='string'?body.monthlyGross:'';
  if(body.hireVerified!==true||proof.length<20||!/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/.test(gross))
   return respond({code:'HIRE_DOCUMENTATION_REQUIRED'},400);
  const salaryMonthlyCents=Math.round(Number(gross)*100);
  if(salaryMonthlyCents<100||salaryMonthlyCents>5000000000||
   (item.salary_min!=null&&salaryMonthlyCents<item.salary_min*100)||
   (item.salary_max!=null&&salaryMonthlyCents>item.salary_max*100))
   return respond({code:'MONTHLY_SALARY_OUTSIDE_AGREED_BRIEF'},409);
  const quote=await db.from('talent_od_quotes').select('percentage,quote_hash,model,currency,state')
   .eq('request_id',item.id).eq('state','accepted').maybeSingle();
  if(quote.error)return respond({code:'UNAVAILABLE'},503);
  const percent=Number(quote.data?.percentage);
  if(!quote.data||quote.data.model!=='success_percentage'||quote.data.currency!=='MXN'||
   !quote.data.quote_hash||!Number.isFinite(percent)||percent<1||percent>40)
   return respond({code:'SIGNED_SUCCESS_FEE_REQUIRED'},409);
  const netCents=Math.round(salaryMonthlyCents*12*percent/100);
  if(!Number.isSafeInteger(netCents)||netCents<=0)return respond({code:'INVALID_HONORARIUM'},400);
  const placed=await db.from('talent_od_placements').insert({
   request_id:item.id,profile_id:body.profileId,effective_start:body.startDate,
   verified_by:user.id,invoice_status:'review',
   salary_monthly_cents:salaryMonthlyCents,fee_net_cents:netCents,
   fee_percentage:percent,fee_currency:'MXN',quote_hash:quote.data.quote_hash,hire_evidence:proof
  }).select('id').single();
  if(placed.error)return respond({code:'PLACEMENT_CONFLICT'},409);
  await db.from('talent_od_requests').update({status:'hired',updated_at:new Date().toISOString()}).eq('id',item.id);
  await db.from('talent_od_events').insert({request_id:item.id,event_type:'placement_verified',
   detail:'Incorporación verificada manualmente; revisión de evidencia obligatoria en Harkat: '+proof.slice(0,850),
   visibility:'internal',actor_id:user.id});
  return respond({placementId:placed.data.id,invoiceStatus:'review',feeNetCents:netCents,currency:'MXN'},201);
 }
 return respond({code:'UNKNOWN_ACTION'},400);
}
