import {NextResponse} from 'next/server';
import {createHash} from 'node:crypto';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {operationsStaff} from '../../../../../../lib/operations-server';
import {supportSession} from '../../../../../../lib/support-session';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';
export const runtime='nodejs';
export const dynamic='force-dynamic';

const err=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'no-store'}});
const activityKinds=new Set(['sourcing','outreach','screening','interview','assessment','roleplay','reference','client_meeting','negotiation','followup']);
const stages=['sourced','contacted','screened','evaluating','presented','interviewing','finalist','selected','hired','rejected','withdrawn'];
const hireKinds=new Set(['onboarding','checkin','feedback','risk','replacement_requested','replacement_started','replacement_completed','closure']);
const hireNext:Record<string,string[]>={onboarding:['active','exited','replacement_requested'],active:['exited','replacement_requested','closed'],exited:['replacement_requested','closed'],replacement_requested:['replacement_started','closed'],replacement_started:['replaced','closed'],replaced:['closed'],closed:[]};
const activeStatuses=['approved','in_progress','shortlist_ready'];
export async function POST(req:Request){
 if(process.env.TALENT_ENABLED!=='1')return err('TALENT_DISABLED',404);
 if(!isTrustedBrowserRequest(req))return err('TALENT_FORBIDDEN',403);
 const staff=await operationsStaff();
 if(!staff||staff.profile.role!=='owner'||await supportSession())return err('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-operations-owner:'+staff.user.id,90,3600)).allowed)return err('RATE_LIMITED',429);
 let f:FormData;try{f=await boundedForm(req,13500);}catch{return err('TALENT_INVALID_INPUT',413);}
 const val=(key:string)=>String(f.get(key)??'').trim();
 const action=val('action'),requestId=val('requestId'),linkId=val('linkId'),actor=staff.user.id;
 if(!isUuid(requestId)||!['activity','stage','offer','publish_offer','withdraw_offer','hire','hire_event','hire_status','session_create','session_start','session_finish','session_cancel','agreement_propose','activity_complete'].includes(action))
  return err('TALENT_INVALID_INPUT');
 const admin=createAdminSupabase();
 const request=await admin.from('talent_employer_requests')
  .select('id,organization_id,status,openings,position_title,quoted_fee_cents,quoted_currency,quoted_fee_model').eq('id',requestId).maybeSingle();
 if(request.error)return err('TALENT_UNAVAILABLE',503);
 if(!request.data)return err('TALENT_NOT_FOUND',404);
 if(!activeStatuses.includes(request.data.status)&&!(action==='hire_event'||action==='hire_status'||action==='activity_complete'))
  return err('TALENT_INVALID_TRANSITION',409);
 const back=(result:string)=>{
  const url=new URL('/admin/crm/talent/operaciones',req.url);url.searchParams.set('case',requestId);url.searchParams.set('result',result);
  return NextResponse.redirect(url,303);
 };
 const caseLink=async(id:string)=>{
  if(!isUuid(id))return null;
  const link=await admin.from('talent_employer_candidate_links')
   .select('id,candidate_id,consent_status,published_at,pipeline_stage').eq('id',id).eq('request_id',requestId).maybeSingle();
  if(link.error)throw Error('TALENT_UNAVAILABLE');
  return link.data;
 };
 const ensureVisible=async(id:string)=>{
  const link=await caseLink(id);
  if(!link||link.consent_status!=='accepted'||!link.published_at)return null;
  const c=await admin.from('talent_network_candidates').select('id,status,consents')
   .eq('id',link.candidate_id).maybeSingle();
  if(c.error)throw Error('TALENT_UNAVAILABLE');
  return candidateShareEligible(c.data as Candidate|null)?link:null;
 };
 try{
 if(action==='activity_complete'){
  const activityId=val('activityId');
  if(!isUuid(activityId))return err('TALENT_INVALID_INPUT');
  const done=await admin.from('talent_employer_case_activities')
   .update({status:'completed',completed_at:new Date().toISOString(),updated_at:new Date().toISOString(),updated_by:actor})
   .eq('id',activityId).eq('request_id',requestId).in('status',['planned','in_progress'])
   .select('id').maybeSingle();
  if(done.error)return err('TALENT_UNAVAILABLE',503);
  if(!done.data)return err('TALENT_INVALID_TRANSITION',409);
  return NextResponse.redirect(new URL('/admin/crm/headhunting/agenda',req.url),303);
 }
 if(action==='agreement_propose'){
  const terms=val('terms');
  if(terms.length<30||terms.length>8000||!request.data.quoted_currency||
     !request.data.quoted_fee_model||!Number.isSafeInteger(Number(request.data.quoted_fee_cents))||
     Number(request.data.quoted_fee_cents)<=0)return err('TALENT_AGREEMENT_INVALID',400);
  const latest=await admin.from('talent_employer_service_agreements')
   .select('id,version,status').eq('request_id',requestId)
   .order('version',{ascending:false}).limit(1);
  if(latest.error)return err('TALENT_AGREEMENT_UNAVAILABLE',503);
  if(latest.data?.[0]&&latest.data[0].status!=='declined')
   return err('TALENT_AGREEMENT_ALREADY_PROPOSED',409);
  const version=Number(latest.data?.[0]?.version??0)+1;
  const amount=Number(request.data.quoted_fee_cents);
  const currency=request.data.quoted_currency,model=request.data.quoted_fee_model;
  const digest=createHash('sha256').update(JSON.stringify([requestId,version,amount,currency,model,terms])).digest('hex');
  const saved=await admin.from('talent_employer_service_agreements').insert({
   request_id:requestId,version,position_title:request.data.position_title,
   fee_cents:amount,currency,fee_model:model,terms,terms_sha:digest,proposed_by:actor
  }).select('id').single();
  if(saved.error)return err(saved.error.code==='23505'?'TALENT_AGREEMENT_CONFLICT':'TALENT_AGREEMENT_UNAVAILABLE',409);
  return back('agreement_proposed');
 }
 if(action==='session_create'){
  const kind=val('kind'),title=val('title'),instructions=val('instructions'),
   criteria=val('criteria'),date=val('scheduledDay'),clock=val('scheduledAt'),duration=Number(val('durationMinutes')||45);
  if(!isUuid(linkId)||!['interview','assessment','roleplay'].includes(kind)||
     title.length<3||title.length>180||instructions.length<15||instructions.length>6000||
     criteria.length<8||criteria.length>3000||!Number.isInteger(duration)||duration<10||duration>240||
     (date!==''&&!/^\d{4}-\d{2}-\d{2}$/.test(date))||
     (clock!==''&&!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(clock)))return err('TALENT_INVALID_INPUT');
  if(!(await ensureVisible(linkId)))return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  const scheduled=clock?new Date(clock+':00-06:00'):date?new Date(date+'T12:00:00Z'):null;
  if(scheduled&&Number.isNaN(scheduled.getTime()))return err('TALENT_INVALID_INPUT');
  if(clock&&scheduled&&scheduled.getTime()<Date.now()-300000)return err('TALENT_SESSION_IN_PAST',409);
  if(scheduled){
   // The owner runs these interviews personally; do not double-book across client cases.
   const overlap=await admin.from('talent_employer_case_sessions')
    .select('id,scheduled_at,duration_minutes,status').in('status',['planned','in_progress'])
    .gte('scheduled_at',new Date(scheduled.getTime()-240*60000).toISOString())
    .lt('scheduled_at',new Date(scheduled.getTime()+duration*60000).toISOString()).limit(250);
   if(overlap.error)return err('TALENT_SESSION_UNAVAILABLE',503);
   if((overlap.data??[]).some(x=>x.scheduled_at&&scheduled.getTime()<Date.parse(x.scheduled_at)+x.duration_minutes*60000))
    return err('TALENT_SESSION_CONFLICT',409);
  }
  const row=await admin.from('talent_employer_case_sessions').insert({
   request_id:requestId,link_id:linkId,kind,title,instructions,criteria,
   scheduled_at:scheduled?.toISOString()??null,duration_minutes:duration,created_by:actor
  }).select('id').single();
  if(row.error)return err('TALENT_SESSION_UNAVAILABLE',503);
  return back('session_planned');
 }
 if(action==='session_start'||action==='session_finish'||action==='session_cancel'){
  const sessionId=val('sessionId');
  if(!isUuid(sessionId))return err('TALENT_INVALID_INPUT');
  const session=await admin.from('talent_employer_case_sessions')
   .select('id,request_id,link_id,status').eq('id',sessionId).eq('request_id',requestId).maybeSingle();
  if(session.error)return err('TALENT_SESSION_UNAVAILABLE',503);
  if(!session.data)return err('TALENT_SESSION_NOT_FOUND',404);
  if(!(await ensureVisible(session.data.link_id)))return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  if(action==='session_finish'){
   const score=Number(val('score')),summary=val('summary'),privateNotes=val('privateNotes');
   if(!Number.isInteger(score)||score<0||score>100||summary.length<12||summary.length>2400||
      privateNotes.length>6000)return err('TALENT_INVALID_INPUT');
   const done=await admin.rpc('talent_employer_finish_case_session',{
    p_session:sessionId,p_actor:actor,p_score:score,p_summary:summary,p_notes:privateNotes
   });
   if(done.error)return err('TALENT_SESSION_CANNOT_COMPLETE',409);
   return back('session_completed');
  }
  if(action==='session_start'&&session.data.status!=='planned')return err('TALENT_INVALID_TRANSITION',409);
  if(action==='session_cancel'&&!['planned','in_progress'].includes(session.data.status))return err('TALENT_INVALID_TRANSITION',409);
  const changed=await admin.from('talent_employer_case_sessions').update({
   status:action==='session_start'?'in_progress':'canceled',
   started_at:action==='session_start'?new Date().toISOString():undefined,
   updated_at:new Date().toISOString()
  }).eq('id',sessionId).eq('request_id',requestId).eq('status',session.data.status)
   .select('id').maybeSingle();
  if(changed.error||!changed.data)return err('TALENT_INVALID_TRANSITION',409);
  return back(action==='session_start'?'session_started':'session_canceled');
 }
 if(action==='activity'){
  const kind=val('kind'),summary=val('summary'),details=val('privateDetails'),
   next=val('nextStep'),status=val('status'),date=val('dueAt'),minutes=Number(val('minutesSpent')||0);
  if(!activityKinds.has(kind)||!['planned','in_progress','completed'].includes(status)||
    summary.length<8||summary.length>2000||details.length>3000||next.length>350||
    (date&&!/^\d{4}-\d{2}-\d{2}$/.test(date))||!Number.isInteger(minutes)||minutes<0||minutes>1440)
   return err('TALENT_INVALID_INPUT');
  if(linkId&&!(await caseLink(linkId)))return err('TALENT_NOT_FOUND',404);
  const row=await admin.from('talent_employer_case_activities').insert({
   request_id:requestId,link_id:linkId||null,kind,status,summary,minutes_spent:minutes,
   private_details:details||null,next_step:next||null,
   due_at:date?new Date(date+'T12:00:00.000Z').toISOString():null,
   completed_at:status==='completed'?new Date().toISOString():null,created_by:actor
  }).select('id').single();
  if(row.error)return err('TALENT_UNAVAILABLE',503);
  return back('activity_saved');
 }
 if(action==='stage'){
  const stage=val('stage');
  if(!stages.includes(stage))return err('TALENT_INVALID_INPUT');
  const link=await caseLink(linkId);if(!link)return err('TALENT_NOT_FOUND',404);
  if(['presented','interviewing','finalist','selected','hired'].includes(stage)&&!(await ensureVisible(linkId)))
   return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  if(stage==='hired')return err('TALENT_HIRE_CONFIRMATION_REQUIRED',409);
  const updated=await admin.from('talent_employer_candidate_links')
   .update({pipeline_stage:stage,changed_by:actor,updated_at:new Date().toISOString()})
   .eq('id',linkId).eq('request_id',requestId).select('id').maybeSingle();
  if(updated.error||!updated.data)return err('TALENT_UNAVAILABLE',503);
  return back('stage_saved');
 }
 if(action==='offer'){
  const salary=val('salary'),title=val('jobTitle'),terms=val('terms'),currency=val('currency'),
   period=val('salaryPeriod'),start=val('startDate'),guarantee=Number(val('guaranteeDays'));
  if(!/^\d{1,10}(?:\.\d{1,2})?$/.test(salary)||Number(salary)<=0||
    !['MXN','USD'].includes(currency)||!['month','year'].includes(period)||
    title.length<2||title.length>160||terms.length<15||terms.length>6000||
    !Number.isInteger(guarantee)||guarantee<0||guarantee>365||
    (start&&!/^\d{4}-\d{2}-\d{2}$/.test(start)))return err('TALENT_INVALID_INPUT');
  if(!(await ensureVisible(linkId)))return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  const created=await admin.from('talent_employer_offers').insert({
   request_id:requestId,link_id:linkId,offer_key:crypto.randomUUID(),
   job_title:title,salary_cents:Math.round(Number(salary)*100),currency,salary_period:period,
   proposed_start_date:start||null,guarantee_days:guarantee,terms,created_by:actor
  }).select('id').single();
  if(created.error)return err('TALENT_UNAVAILABLE',503);
  return back('offer_created');
 }
 if(action==='publish_offer'||action==='withdraw_offer'){
  const offerId=val('offerId');if(!isUuid(offerId))return err('TALENT_INVALID_INPUT');
  const offer=await admin.from('talent_employer_offers').select('id,link_id,status')
   .eq('id',offerId).eq('request_id',requestId).maybeSingle();
  if(offer.error||!offer.data)return err('TALENT_NOT_FOUND',404);
  if(action==='publish_offer'&&(offer.data.status!=='draft'||!(await ensureVisible(offer.data.link_id))))
   return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  if(action==='withdraw_offer'&&!['draft','presented','authorized'].includes(offer.data.status))
   return err('TALENT_INVALID_TRANSITION',409);
  const changed=await admin.from('talent_employer_offers').update({
   status:action==='publish_offer'?'presented':'withdrawn',updated_by:actor,updated_at:new Date().toISOString()
  }).eq('id',offerId).eq('request_id',requestId).eq('status',action==='publish_offer'?'draft':offer.data.status)
   .select('id').maybeSingle();
  if(changed.error||!changed.data)return err('TALENT_INVALID_TRANSITION',409);
  return back('offer_saved');
 }
 if(action==='hire'){
  const offerId=val('offerId'),start=val('startDate');
  if(!isUuid(offerId)||!/^\d{4}-\d{2}-\d{2}$/.test(start))return err('TALENT_INVALID_INPUT');
  const offer=await admin.from('talent_employer_offers').select('id,link_id,status,candidate_decision')
   .eq('id',offerId).eq('request_id',requestId).eq('status','authorized').maybeSingle();
  if(offer.error||!offer.data)return err('TALENT_OFFER_NOT_AUTHORIZED',409);
  if(offer.data.candidate_decision!=='accepted')return err('TALENT_CANDIDATE_ACCEPTANCE_REQUIRED',409);
  if(!(await ensureVisible(offer.data.link_id)))return err('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
  const saved=await admin.rpc('talent_employer_confirm_hire',{
   p_request:requestId,p_offer:offerId,p_actor:actor,p_start:start
  });
  if(saved.error)return err(saved.error.message.includes('CAPACITY')?'TALENT_CAPACITY_REACHED':'TALENT_HIRE_FAILED',409);
  return back('hire_recorded');
 }
 const hireId=val('hireId');
 if(!isUuid(hireId))return err('TALENT_INVALID_INPUT');
 const hire=await admin.from('talent_employer_hires')
  .select('id,request_id,status,guarantee_end_at').eq('request_id',requestId).eq('id',hireId).maybeSingle();
 if(hire.error||!hire.data)return err('TALENT_NOT_FOUND',404);
 if(action==='hire_event'){
  const kind=val('kind'),summary=val('summary'),at=val('nextActionAt');
  if(!hireKinds.has(kind)||summary.length<8||summary.length>2000||
   (at&&!/^\d{4}-\d{2}-\d{2}$/.test(at)))return err('TALENT_INVALID_INPUT');
  const saved=await admin.from('talent_employer_hire_events').insert({
   request_id:requestId,hire_id:hireId,kind,summary,visible_to_employer:f.get('visibleToEmployer')==='yes',
   next_action_at:at?new Date(at+'T12:00:00.000Z').toISOString():null,actor_id:actor
  });
  if(saved.error)return err('TALENT_UNAVAILABLE',503);
  return back('posthire_saved');
 }
 if(action==='hire_status'){
  const status=val('status');
  if(!hireNext[hire.data.status]?.includes(status))return err('TALENT_INVALID_TRANSITION',409);
  const saved=await admin.from('talent_employer_hires').update({
   status,updated_by:actor,updated_at:new Date().toISOString()
  }).eq('id',hireId).eq('request_id',requestId).eq('status',hire.data.status)
   .select('id').maybeSingle();
  if(saved.error||!saved.data)return err('TALENT_INVALID_TRANSITION',409);
  return back('posthire_saved');
 }
 return err('TALENT_INVALID_INPUT');
 }catch{return err('TALENT_UNAVAILABLE',503);}
}
