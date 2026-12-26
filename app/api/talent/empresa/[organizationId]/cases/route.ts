import {employerAccess} from '../../../../../../lib/talent/employer-requests';
import type {createAdminSupabase} from '../../../../../../lib/admin';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isUuid} from '../../../../../../lib/workspace-sandbox';
export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{organizationId:string}>};
const fail=(code:string,status=400)=>Response.json({code},{status,headers:{'Cache-Control':'private, no-store'}});
const active=['in_progress','shortlist_ready','completed'];
async function activeLinks(admin:ReturnType<typeof createAdminSupabase>,requestId:string){
 const links=await admin.from('talent_employer_candidate_links').select('id,candidate_id')
  .eq('request_id',requestId).eq('consent_status','accepted').not('published_at','is',null).limit(500);
 if(links.error)throw Error('TALENT_UNAVAILABLE');
 const ids=[...new Set((links.data??[]).map(x=>x.candidate_id))];
 if(!ids.length)return new Set<string>();
 const candidates=await admin.from('talent_network_candidates').select('id,status,consents').in('id',ids);
 if(candidates.error)throw Error('TALENT_UNAVAILABLE');
 const current=new Set((candidates.data??[]).filter(x=>candidateShareEligible(x as Candidate)).map(x=>x.id));
 return new Set((links.data??[]).filter(x=>current.has(x.candidate_id)).map(x=>x.id));
}
export async function GET(req:Request,{params}:Context){
 if(process.env.TALENT_ENABLED!=='1')return fail('TALENT_DISABLED',404);
 const {organizationId}=await params;
 const ctx=await employerAccess(organizationId);
 if(!ctx)return fail('TALENT_FORBIDDEN',403);
 const requestId=new URL(req.url).searchParams.get('requestId');
 if(!isUuid(requestId))return fail('TALENT_INVALID_INPUT');
 const reqRow=await ctx.admin.from('talent_employer_requests').select('id,status,openings,position_title,closure_kind,closed_at')
  .eq('id',requestId).eq('organization_id',organizationId).maybeSingle();
 if(reqRow.error)return fail('TALENT_UNAVAILABLE',503);
 if(!reqRow.data)return fail('TALENT_NOT_FOUND',404);
 try{
  const allowed=await activeLinks(ctx.admin,requestId);
  const [feedback,offers,hires,events,fees,invoices,agreements]=await Promise.all([
   ctx.admin.from('talent_employer_client_feedback').select('id,link_id,decision,note,created_at').eq('request_id',requestId).order('created_at',{ascending:false}).limit(50),
   ctx.admin.from('talent_employer_offers').select('id,link_id,job_title,salary_cents,currency,salary_period,proposed_start_date,guarantee_days,terms,status,candidate_decision,created_at')
    .eq('request_id',requestId).in('status',['presented','authorized','declined','hired','withdrawn']).order('created_at',{ascending:false}).limit(50),
   ctx.admin.from('talent_employer_hires').select('id,link_id,start_date,guarantee_end_at,status,hired_at')
    .eq('request_id',requestId).order('hired_at',{ascending:false}).limit(50),
   ctx.admin.from('talent_employer_hire_events').select('id,hire_id,kind,summary,created_at')
    .eq('request_id',requestId).eq('visible_to_employer',true).in('kind',['onboarding','checkin','feedback','replacement_requested','replacement_started','replacement_completed','closure']).order('created_at',{ascending:false}).limit(100),
   ctx.admin.from('talent_employer_fee_milestones').select('id,kind,due_when,description,amount_cents,currency,status,created_at')
    .eq('request_id',requestId).order('created_at',{ascending:false}).limit(100),
   ctx.admin.from('talent_employer_service_invoices').select('id,milestone_id,mode,state,amount_cents,currency,tax_cents,total_cents,refunded_cents,sent_at')
    .eq('request_id',requestId).order('created_at',{ascending:false}).limit(100),
   ctx.admin.from('talent_employer_service_agreements')
    .select('id,version,position_title,fee_cents,currency,fee_model,terms,terms_sha,status,proposed_at,resolved_at')
    .eq('request_id',requestId).order('version',{ascending:false}).limit(20)
  ]);
  if(feedback.error||offers.error||hires.error||events.error||fees.error||invoices.error||agreements.error)return fail('TALENT_UNAVAILABLE',503);
  const released=['shortlist_ready','completed'].includes(reqRow.data.status)&&allowed.size>=2&&allowed.size<=5;
  const shownOffers=released?(offers.data??[]).filter(x=>allowed.has(x.link_id)):[];
  const shownFeedback=released?(feedback.data??[]).filter(x=>allowed.has(x.link_id)):[];
  // The buyer can follow contractual hire/guarantee states after consent expires,
  // but must not see private sourcing notes or a revoked person's identity.
  return Response.json({
   offers:shownOffers,feedback:shownFeedback,agreements:agreements.data??[],
   hires:(hires.data??[]).map(h=>({id:h.id,linkId:allowed.has(h.link_id)?h.link_id:null,
    startDate:h.start_date,guaranteeEndAt:h.guarantee_end_at,status:h.status,hiredAt:h.hired_at})),
   followups:(events.data??[]).filter(e=>['onboarding','checkin','feedback','replacement_requested','replacement_started','replacement_completed','closure'].includes(e.kind))
     .map(e=>({id:e.id,hireId:e.hire_id,kind:e.kind,summary:e.kind==='replacement_requested'?'Solicitud de reemplazo recibida':e.summary,createdAt:e.created_at})),
   fees:(fees.data??[]).map(x=>({id:x.id,kind:x.kind,dueWhen:x.due_when,description:x.description,
    amountCents:Number(x.amount_cents),currency:x.currency,status:x.status,createdAt:x.created_at})),
   invoices:(invoices.data??[]).map(x=>({id:x.id,milestoneId:x.milestone_id,mode:x.mode,state:x.state,
    amountCents:Number(x.amount_cents),currency:x.currency,taxCents:x.tax_cents==null?null:Number(x.tax_cents),
    totalCents:x.total_cents==null?null:Number(x.total_cents),
    refundedCents:Number(x.refunded_cents),sentAt:x.sent_at})),
   requestStatus:reqRow.data.status,closureKind:reqRow.data.closure_kind,closedAt:reqRow.data.closed_at,positionTitle:reqRow.data.position_title,openings:reqRow.data.openings
  },{headers:{'Cache-Control':'private, no-store'}});
 }catch{return fail('TALENT_UNAVAILABLE',503);}
}
export async function POST(req:Request,{params}:Context){
 if(process.env.TALENT_ENABLED!=='1')return fail('TALENT_DISABLED',404);
 if(!isTrustedBrowserRequest(req))return fail('TALENT_FORBIDDEN',403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return fail('TALENT_INVALID_INPUT',415);
 const {organizationId}=await params,ctx=await employerAccess(organizationId);
 if(!ctx)return fail('TALENT_FORBIDDEN',403);
 if(!(await consumeRateLimit('talent-b2b-employer-cases:'+ctx.user.id,40,3600)).allowed)return fail('RATE_LIMITED',429);
 if(Number(req.headers.get('content-length')||0)>5500)return fail('TALENT_INVALID_INPUT',413);
 const text=await req.text();
 if(text.length>5500)return fail('TALENT_INVALID_INPUT',413);
 let payload:unknown;try{payload=JSON.parse(text);}catch{return fail('TALENT_INVALID_INPUT');}
 if(!payload||typeof payload!=='object'||Array.isArray(payload))return fail('TALENT_INVALID_INPUT');
 const r=payload as Record<string,unknown>,action=String(r.action??''),requestId=r.requestId;
 if(!isUuid(requestId)||!['feedback','authorize_offer','decline_offer','replacement','posthire_feedback','accept_agreement','decline_agreement'].includes(action))
  return fail('TALENT_INVALID_INPUT');
 const request=await ctx.admin.from('talent_employer_requests').select('id,status,organization_id')
  .eq('id',requestId).eq('organization_id',organizationId).maybeSingle();
 if(request.error)return fail('TALENT_UNAVAILABLE',503);
 if(!request.data)return fail('TALENT_NOT_FOUND',404);
 if(action==='accept_agreement'||action==='decline_agreement'){
  if(!['approved','in_progress','shortlist_ready'].includes(request.data.status)||
     !isUuid(r.agreementId)||r.confirmed!==true||
     typeof r.termsSha!=='string'||!(/^[0-9a-f]{64}$/).test(r.termsSha)||
     Object.keys(r).some(k=>!['action','requestId','agreementId','confirmed','termsSha','note'].includes(k)))
   return fail('TALENT_INVALID_INPUT',400);
  const note=typeof r.note==='string'?r.note.trim():'';
  if(action==='decline_agreement'&&(note.length<8||note.length>2000))
   return fail('TALENT_INVALID_INPUT',400);
  const latest=await ctx.admin.from('talent_employer_service_agreements')
   .select('id,version,status,terms_sha').eq('request_id',requestId)
   .order('version',{ascending:false}).limit(1);
  if(latest.error)return fail('TALENT_UNAVAILABLE',503);
  const agreement=latest.data?.[0];
  if(!agreement||agreement.id!==r.agreementId||agreement.status!=='proposed'||
     agreement.terms_sha!==r.termsSha)return fail('TALENT_AGREEMENT_STALE',409);
  const status=action==='accept_agreement'?'accepted':'declined';
  const changed=await ctx.admin.from('talent_employer_service_agreements').update({
   status,resolved_by:ctx.user.id,resolved_at:new Date().toISOString(),
   decision_note:status==='declined'?note:null
  }).eq('id',agreement.id).eq('request_id',requestId).eq('status','proposed')
   .eq('terms_sha',agreement.terms_sha).select('id').maybeSingle();
  if(changed.error)return fail('TALENT_UNAVAILABLE',503);
  if(!changed.data)return fail('TALENT_AGREEMENT_STALE',409);
  return Response.json({recorded:true,status,message:'Tu respuesta contractual quedó registrada en el expediente privado.'});
 }
 if(!active.includes(request.data.status))return fail('TALENT_INVALID_TRANSITION',409);
 try{
  if(action==='feedback'){
   if(!['shortlist_ready','completed'].includes(request.data.status))return fail('TALENT_SHORTLIST_NOT_RELEASED',409);
   if(Object.keys(r).some(x=>!['action','requestId','linkId','decision','note'].includes(x))||
    !isUuid(r.linkId)||!['interview','advance','decline','select','request_details'].includes(String(r.decision))||
    typeof r.note!=='string'||r.note.trim().length<8||r.note.length>1500)return fail('TALENT_INVALID_INPUT');
   const allowed=await activeLinks(ctx.admin,requestId);
   if(!allowed.has(r.linkId)||allowed.size<2||allowed.size>5)return fail('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
   const inserted=await ctx.admin.from('talent_employer_client_feedback').insert({
    request_id:requestId,link_id:r.linkId,decision:r.decision,note:r.note.trim(),submitted_by:ctx.user.id
   }).select('id').single();
   if(inserted.error)return fail('TALENT_UNAVAILABLE',503);
   return Response.json({id:inserted.data.id,recorded:true,message:'Garciloga recibió tu decisión. No implica contratación automática.'});
  }
  if(action==='authorize_offer'||action==='decline_offer'){
   if(Object.keys(r).some(x=>!['action','requestId','offerId','confirmed','reason'].includes(x))||
     !isUuid(r.offerId)||r.confirmed!==true)return fail('TALENT_INVALID_INPUT');
   const reason=action==='decline_offer'&&typeof r.reason==='string'?r.reason.trim():'';
   if(action==='decline_offer'&&(reason.length<8||reason.length>2000))return fail('TALENT_INVALID_INPUT');
   const offer=await ctx.admin.from('talent_employer_offers').select('id,link_id,status')
    .eq('id',r.offerId).eq('request_id',requestId).eq('status','presented').maybeSingle();
   if(offer.error)return fail('TALENT_UNAVAILABLE',503);
   if(!offer.data)return fail('TALENT_INVALID_TRANSITION',409);
   const allowed=await activeLinks(ctx.admin,requestId);
   if(!allowed.has(offer.data.link_id))return fail('TALENT_CANDIDATE_CONSENT_REQUIRED',409);
   const status=action==='authorize_offer'?'authorized':'declined';
   const saved=await ctx.admin.from('talent_employer_offers').update({
    status,decline_reason:status==='declined'?reason:null,
    authorized_by:ctx.user.id,authorized_at:new Date().toISOString(),updated_by:ctx.user.id,updated_at:new Date().toISOString()
   }).eq('id',r.offerId).eq('request_id',requestId).eq('status','presented').select('id').maybeSingle();
   if(saved.error||!saved.data)return fail('TALENT_INVALID_TRANSITION',409);
   return Response.json({status,message:'Respuesta comercial registrada. Garciloga coordinará los siguientes pasos.'});
  }
  const hireId=r.hireId;
  if(!isUuid(hireId)||typeof r.note!=='string'||r.note.trim().length<8||r.note.length>2000||
    Object.keys(r).some(x=>!['action','requestId','hireId','note'].includes(x)))return fail('TALENT_INVALID_INPUT');
  const hire=await ctx.admin.from('talent_employer_hires').select('id,status,guarantee_end_at')
   .eq('id',hireId).eq('request_id',requestId).maybeSingle();
  if(hire.error)return fail('TALENT_UNAVAILABLE',503);
  if(!hire.data)return fail('TALENT_NOT_FOUND',404);
  if(action==='replacement'){
   const result=await ctx.admin.rpc('talent_employer_request_replacement',{
    p_request:requestId,p_hire:hireId,p_actor:ctx.user.id,p_reason:r.note.trim()
   });
   if(result.error)return fail(/GUARANTEE_EXPIRED/.test(result.error.message)?'TALENT_GUARANTEE_EXPIRED':'TALENT_REPLACEMENT_UNAVAILABLE',409);
   return Response.json({id:result.data,status:'replacement_requested'});
  }
  if(!['onboarding','active','exited','replacement_requested','replacement_started'].includes(hire.data.status))
   return fail('TALENT_INVALID_TRANSITION',409);
  const result=await ctx.admin.from('talent_employer_hire_events').insert({
   request_id:requestId,hire_id:hireId,kind:'feedback',summary:r.note.trim(),actor_id:ctx.user.id,visible_to_employer:true
  }).select('id').single();
  if(result.error)return fail('TALENT_UNAVAILABLE',503);
  return Response.json({id:result.data.id,recorded:true});
 }catch{return fail('TALENT_UNAVAILABLE',503);}
}
