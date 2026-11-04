import {createHash} from 'node:crypto';
import published from '../../../../../../lib/position-curricula/published.json' with {type:'json'};
import {employerAccess} from '../../../../../../lib/talent/employer-requests';
import {consumeRateLimit} from '../../../../../../lib/rate-limit';
import {isTrustedBrowserRequest} from '../../../../../../lib/security';
import {candidateShareEligible} from '../../../../../../lib/talent/employer-shortlists';
import {employerStripeQAEnabled} from '../../../../../../lib/talent/employer-billing';
import type {Candidate} from '../../../../../../lib/talent/network/model.ts';

export const runtime='nodejs';
export const dynamic='force-dynamic';
type Context={params:Promise<{organizationId:string}>};
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Garciloga-Commit':process.env.VERCEL_GIT_COMMIT_SHA??''}});
const enabled=()=>process.env.TALENT_ENABLED==='1';
const uuid=(s:unknown):s is string=>typeof s==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
const cleanList=(v:unknown)=>{
 if(!Array.isArray(v)||v.length<1||v.length>40)return null;
 const values=v.map(x=>typeof x==='string'?x.trim():'');
 if(values.some(x=>!x||x.length>500)||new Set(values).size!==values.length)return null;
 return values;
};
async function bodyLimited(req:Request){
 if(Number(req.headers.get('content-length')||0)>22000)return null;
 const text=await req.text();
 if(text.length>22000)return null;
 try{return JSON.parse(text) as unknown;}catch{return null;}
}
export async function GET(_req:Request,{params}:Context){
 if(!enabled())return reply({code:'TALENT_DISABLED'},404);
 const {organizationId}=await params;
 const ctx=await employerAccess(organizationId);
 if(!ctx)return reply({code:'TALENT_FORBIDDEN'},403);
 const {data,error}=await ctx.admin.from('talent_employer_requests')
  .select('id,position_title,position_key,service_kind,openings,status,created_at,updated_at,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model')
  .eq('organization_id',organizationId).order('created_at',{ascending:false}).limit(100);
 if(error)return reply({code:'TALENT_UNAVAILABLE'},503);
 const requests=data??[],active=requests.filter(x=>['shortlist_ready','completed'].includes(x.status));
 const shortlists:Record<string,{linkId:string;name:string;skills:string[];evidence:{kind:string;title:string;summary:string;source:string}[]}[]>={};
 if(active.length){
  const ids=active.map(x=>x.id);
  const links=await ctx.admin.from('talent_employer_candidate_links')
   .select('id,request_id,candidate_id,evidence_sharing_granted_at,evidence_sharing_revoked_at').in('request_id',ids)
   .eq('consent_status','accepted').not('published_at','is',null).limit(500);
  if(links.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  const candidateIds=[...new Set((links.data??[]).map(x=>x.candidate_id))];
  if(candidateIds.length){
   const people=await ctx.admin.from('talent_network_candidates')
    .select('id,display_name,skills,status,consents').in('id',candidateIds).limit(500);
   if(people.error)return reply({code:'TALENT_UNAVAILABLE'},503);
   const allowed=new Map((people.data??[]).filter(p=>candidateShareEligible(p as Candidate)).map(p=>[p.id,p]));
   const consenting=(links.data??[]).filter(x=>allowed.has(x.candidate_id)&&x.evidence_sharing_granted_at&&!x.evidence_sharing_revoked_at);
   const evidenceByLink=new Map<string,{kind:string;title:string;summary:string;source:string}[]>();
   if(consenting.length){
    const reports=await ctx.admin.from('talent_employer_case_evidence')
      .select('link_id,kind,title,summary,source').in('link_id',consenting.map(x=>x.id))
      .eq('share_approved',true).limit(500);
    if(reports.error)return reply({code:'TALENT_UNAVAILABLE'},503);
    for(const entry of reports.data??[]){
     const list=evidenceByLink.get(entry.link_id)??[];
     list.push({kind:entry.kind,title:entry.title,summary:entry.summary,source:entry.source});
     evidenceByLink.set(entry.link_id,list);
    }
   }
   for(const link of links.data??[]){
    const person=allowed.get(link.candidate_id);
    if(!person)continue;
    (shortlists[link.request_id]??=[]).push({
     linkId:link.id,name:person.display_name,skills:(person.skills??[]).slice(0,20),
     evidence:evidenceByLink.get(link.id)??[]
    });
   }
   // Only a curated 2–5-person release is shown to buyers; never expose a partial draft.
   for(const [requestId,items] of Object.entries(shortlists)){
    if(items.length<2||items.length>5)delete shortlists[requestId];
   }
  }
 }
 const billing:Record<string,{state:string;netCents:number;taxCents:number|null;totalCents:number|null}>={};
 if(employerStripeQAEnabled()&&requests.length){
  const entries=await ctx.admin.from('talent_employer_test_invoices')
    .select('request_id,state,quoted_fee_cents,tax_cents,total_cents')
    .in('request_id',requests.map(r=>r.id)).limit(100);
  if(entries.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  for(const inv of entries.data??[])billing[inv.request_id]={
   state:inv.state,netCents:Number(inv.quoted_fee_cents),
   taxCents:inv.tax_cents==null?null:Number(inv.tax_cents),
   totalCents:inv.total_cents==null?null:Number(inv.total_cents)
  };
 }
 return reply({requests,shortlists,billing});
}
export async function POST(req:Request,{params}:Context){
 if(!enabled())return reply({code:'TALENT_DISABLED'},404);
 if(!isTrustedBrowserRequest(req))return reply({code:'TALENT_FORBIDDEN'},403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))return reply({code:'TALENT_INVALID_INPUT'},415);
 const {organizationId}=await params;
 const ctx=await employerAccess(organizationId);
 if(!ctx)return reply({code:'TALENT_FORBIDDEN'},403);
 if(!(await consumeRateLimit('talent-employer-request:'+ctx.user.id,12,3600)).allowed)return reply({code:'RATE_LIMITED'},429);
 const raw=await bodyLimited(req);
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return reply({code:'TALENT_INVALID_INPUT'},400);
 const r=raw as Record<string,unknown>;
 if(r.action==='accept_quote'){
  if(Object.keys(r).some(k=>!['action','requestId','confirmed'].includes(k))||!uuid(r.requestId)||r.confirmed!==true)
   return reply({code:'TALENT_INVALID_INPUT'},400);
  const quote=await ctx.admin.from('talent_employer_requests').select('id,quote_terms,quoted_fee_cents,quoted_currency,quoted_fee_model')
   .eq('id',r.requestId).eq('organization_id',organizationId).eq('status','quoted').maybeSingle();
  if(quote.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!quote.data?.quote_terms?.trim()||!quote.data.quoted_fee_cents||!quote.data.quoted_currency||!quote.data.quoted_fee_model)return reply({code:'TALENT_INVALID_TRANSITION'},409);
  const done=await ctx.admin.from('talent_employer_requests').update({
   status:'approved',changed_by:ctx.user.id,updated_at:new Date().toISOString()
  }).eq('id',r.requestId).eq('organization_id',organizationId).eq('status','quoted').select('id').maybeSingle();
  if(done.error)return reply({code:'TALENT_UNAVAILABLE'},503);
  if(!done.data)return reply({code:'TALENT_INVALID_TRANSITION'},409);
  return reply({id:r.requestId,status:'approved',message:'Propuesta aceptada. Garciloga puede iniciar el servicio.'});
 }

 if(Object.keys(r).some(k=>!['requestKey','positionKey','service','openings','requirements','competencies','responsibilities','observableCriteria'].includes(k)))return reply({code:'TALENT_INVALID_INPUT'},400);
 const publishedRole=published.find(p=>p.key===r.positionKey),service=r.service;
 const openings=r.openings;
 const requirements=cleanList(r.requirements),competencies=cleanList(r.competencies);
 const responsibilities=cleanList(r.responsibilities),criteria=cleanList(r.observableCriteria);
 if(!uuid(r.requestKey)||!publishedRole||!['evaluation','presentation','both'].includes(String(service))||
    !Number.isInteger(openings)||Number(openings)<1||Number(openings)>500||
    !requirements||!competencies||!responsibilities||!criteria)return reply({code:'TALENT_INVALID_INPUT'},400);
 const payload={
  organization_id:organizationId,requested_by:ctx.user.id,request_key:r.requestKey,
  position_key:publishedRole.key,position_title:publishedRole.title,service_kind:service,
  openings:Number(openings),requirements,competencies,responsibilities,observable_criteria:criteria,
 };
 const fingerprint=createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 const {data,error}=await ctx.admin.from('talent_employer_requests').insert({...payload,fingerprint}).select('id').single();
 if(!error)return reply({id:data.id,status:'requested',message:'Solicitado. Cotización pendiente de Garciloga.'},201);
 if(error.code!=='23505')return reply({code:'TALENT_UNAVAILABLE'},503);
 const old=await ctx.admin.from('talent_employer_requests')
  .select('id,fingerprint').eq('organization_id',organizationId).eq('requested_by',ctx.user.id)
  .eq('request_key',r.requestKey).maybeSingle();
 if(old.error||!old.data)return reply({code:'TALENT_UNAVAILABLE'},503);
 if(old.data.fingerprint!==fingerprint)return reply({code:'TALENT_IDEMPOTENCY_CONFLICT'},409);
 return reply({id:old.data.id,status:'requested',message:'Solicitud ya registrada.'},200);
}
