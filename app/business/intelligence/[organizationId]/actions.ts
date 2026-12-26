'use server';
import {redirect,notFound} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {opsContext,errorCode,type OpsContext} from '../../../../lib/business-operations/server';
import {isUuid} from '../../../../lib/workspace-sandbox';

const text=(f:FormData,k:string,n:number)=>{const v=f.get(k);return typeof v==='string'?v.trim().slice(0,n):'';};
const allowed=new Set(['quality','customer-health','talent-match','process-intelligence','voice','services']);
const id=(f:FormData,k:string)=>{const s=text(f,k,64);return isUuid(s)?s:null;};
const lead=(c:OpsContext)=>{if(!c.lead)throw Error('FORBIDDEN');};
const save=async(c:OpsContext,table:string,row:Record<string,unknown>)=>{
 const {error}=await c.supabase.from(table).insert({...row,organization_id:c.ctx.organizationId});
 if(error)throw Error(errorCode(error));
};
async function action(f:FormData,mod:string,fn:(c:OpsContext)=>Promise<void>){
 const org=text(f,'org',64),c=await opsContext(org,'intelligence');
 if(!c)redirect('/login');
 if(process.env.VERCEL_ENV==='production'&&process.env.GARCILOGA_BUSINESS_INTELLIGENCE_ENABLED!=='1')notFound();
 if(!allowed.has(mod))notFound();
 let issue:string|null=null;
 try{await fn(c);}catch(e){issue=e instanceof Error&&/^[A-Z_]+$/.test(e.message)?e.message:errorCode(e);}
 const to=`/business/intelligence/${c.ctx.organizationId}/${mod}`;
 revalidatePath(to);
 redirect(to+(issue?'?error='+encodeURIComponent(issue):'?ok=1'));
}
export async function addQualityReview(f:FormData){await action(f,'quality',async c=>{
 lead(c);const task=id(f,'task_id');if(!task)throw Error('INVALID_INPUT');
 const rating=text(f,'result',40);
 if(!['passed','needs_improvement','not_assessed'].includes(rating))throw Error('INVALID_INPUT');
 await save(c,'business_bi_quality_reviews',{task_id:task,result:rating,notes:text(f,'notes',4000),reviewer_id:c.ctx.actorId});
});}
export async function addCustomerObservation(f:FormData){await action(f,'customer-health',async c=>{
 lead(c);const status=text(f,'status',20);
 if(!['unknown','stable','attention','critical'].includes(status))throw Error('INVALID_INPUT');
 await save(c,'business_bi_customer_observations',{client_ref:text(f,'client_ref',160),status,evidence_note:text(f,'evidence_note',4000),recorded_by:c.ctx.actorId});
});}
export async function addTalentOpportunity(f:FormData){await action(f,'talent-match',async c=>{
 lead(c);
 const skills=[...new Set(text(f,'skills',1000).split(',').map(s=>s.trim()).filter(Boolean))].slice(0,20);
 const position=text(f,'position_key',64).toLowerCase();
 if(position&&!/^[a-z0-9_-]{2,64}$/.test(position))throw Error('INVALID_INPUT');
 await save(c,'business_bi_talent_opportunities',{title:text(f,'title',160),position_key:position||null,required_skills:skills,description:text(f,'description',4000),created_by:c.ctx.actorId});
});}
export async function expressTalentInterest(f:FormData){await action(f,'talent-match',async c=>{
 const opportunity=id(f,'opportunity_id');if(!opportunity)throw Error('INVALID_INPUT');
 await save(c,'business_bi_talent_interests',{opportunity_id:opportunity,user_id:c.ctx.actorId});
});}
export async function closeTalentOpportunity(f:FormData){await action(f,'talent-match',async c=>{
 lead(c);const opportunity=id(f,'opportunity_id');if(!opportunity)throw Error('INVALID_INPUT');
 const r=await c.supabase.from('business_bi_talent_opportunities').update({status:'closed'}).eq('organization_id',c.ctx.organizationId).eq('id',opportunity).select('id');
 if(r.error||!r.data?.length)throw Error('FORBIDDEN');
});}
export async function addVoiceFeedback(f:FormData){await action(f,'voice',async c=>{
 await save(c,'business_bi_voice_feedback',{body:text(f,'body',4000),share_with_lead:f.get('share_with_lead')==='on',author_id:c.ctx.actorId});
});}
export async function addServiceRequest(f:FormData){await action(f,'services',async c=>{
 const category=text(f,'category',20);if(!['process','training','integration','other'].includes(category))throw Error('INVALID_INPUT');
 await save(c,'business_bi_service_requests',{title:text(f,'title',160),details:text(f,'details',4000),category,requester_id:c.ctx.actorId});
});}
export async function updateServiceRequest(f:FormData){await action(f,'services',async c=>{
 lead(c);const record=id(f,'record_id'),status=text(f,'status',20);
 if(!record||!['in_progress','resolved'].includes(status))throw Error('INVALID_INPUT');
 const r=await c.supabase.from('business_bi_service_requests').update({status}).eq('organization_id',c.ctx.organizationId).eq('id',record).select('id');
 if(r.error||!r.data?.length)throw Error('FORBIDDEN');
});}
