import {inviteNetwork} from '../../../../../lib/talent/integration/server';
import {networkEnvironmentEnabled} from '../../../../../lib/talent/network/policy';
import {NextResponse} from 'next/server';
import {randomBytes,randomUUID} from 'node:crypto';
import {createAdminSupabase} from '../../../../../lib/admin';
import {isTrustedBrowserRequest} from '../../../../../lib/security';
import {consumeRateLimit} from '../../../../../lib/rate-limit';
import {boundedForm} from '../../../../../lib/bounded-form';
import {isUuid} from '../../../../../lib/workspace-sandbox';
import {operationsStaff} from '../../../../../lib/operations-server';
import {validateSource,verifyImport,parseCsv,planOutreach,inviteToApply,withdrawConsent,invitationHash,normalizeSkills,PURPOSES,type AuthorizedSource,type Candidate,type Purpose} from '../../../../../lib/talent/network/index.ts';
import {recordTalentAudit,loadCandidates} from '../../../../../lib/talent/network/server.ts';
/** TALENT-03: acciones de staff. Ninguna acción contacta a nadie automáticamente. */
export async function POST(req:Request){
 if(!networkEnvironmentEnabled(process.env))return Response.json({code:"TALENT_DISABLED"},{status:404});
 if(!isTrustedBrowserRequest(req))return new Response(null,{status:403});
 const staff=await operationsStaff();if(!staff||staff.profile.role!=='owner')return new Response(null,{status:404});
 const rate=await consumeRateLimit('admin-talent-sourcing:'+staff.user.id,120,3600);if(!rate.allowed)return new Response(null,{status:429});
 let form:FormData;try{form=await boundedForm(req,600000);}catch{return new Response(null,{status:413});}
 const text=(k:string)=>String(form.get(k)??''),admin=createAdminSupabase(),actor=staff.user.id;
 const back=(r:string)=>NextResponse.redirect(new URL('/admin/talent/sourcing?result='+r,req.url),303);
 const audit=(action:string,subject:string,detail?:Record<string,string|number|boolean|null>)=>recordTalentAudit(admin,{actor,action,subject,detail});
 const action=text('action');
 if(action==='register_source'){
  const v=validateSource({kind:text('kind'),name:text('name'),origin:text('origin'),legal_basis:text('legal_basis'),evidence:text('evidence'),owner:actor,expires_at:text('expires_at')});
  if(!v.ok)return back('invalid_'+v.error.toLowerCase());
  const r=await admin.from('talent_network_sources').insert({...v.source,approved:false}).select('id').single();
  if(r.error)return back('failed');await audit('source_registered',r.data.id,{kind:v.source.kind});return back('saved');
 }
 if(action==='approve_source'){
  const id=text('source_id');if(!isUuid(id))return back('invalid');
  const cur=await admin.from('talent_network_sources').select('owner').eq('id',id).single();
  if(cur.error)return back('failed');
  if(cur.data.owner===actor)return back('four_eyes'); // segundo par de ojos
  const r=await admin.from('talent_network_sources').update({approved:true,approved_by:actor}).eq('id',id);
  if(r.error)return back('failed');await audit('source_approved',id);return back('saved');
 }
 if(action==='import'){
  const id=text('source_id');if(!isUuid(id))return back('invalid');
  const s=await admin.from('talent_network_sources').select('*').eq('id',id).single();if(s.error)return back('failed');
  const rows=parseCsv(text('csv'));if(!rows.length)return back('invalid');
  const [existing,sup]=await Promise.all([loadCandidates(admin,20000),admin.from('talent_network_suppression').select('contact_hash').limit(100000)]);
  const report=verifyImport(s.data as AuthorizedSource,rows,existing,new Set((sup.data??[]).map(x=>x.contact_hash)),()=>randomUUID());
  if(report.created.length){const ins=await admin.from('talent_network_candidates').insert(report.created.map(({attributes:_a,...c})=>c));if(ins.error)return back('failed');}
  for(const m of new Set(report.merged.map(x=>x.candidate_id))){const c=existing.find(x=>x.id===m)!;await admin.from('talent_network_candidates').update({skills:c.skills,consents:c.consents,email_hash:c.email_hash,phone_hash:c.phone_hash}).eq('id',m);}
  await audit('import',id,{received:report.received,created:report.created.length,merged:report.merged.length,rejected:report.rejected.length,suppressed:report.suppressed,stripped:report.stripped_fields.join(',')});
  return back(`imported_${report.created.length}_${report.merged.length}_${report.rejected.length}_${report.suppressed}`);
 }
 if(action==='create_partner'){
  const name=text('name').trim(),scopes=form.getAll('scopes').map(String),skills=normalizeSkills(text('allowed_skills')),exp=Date.parse(text('expires_at'));
  if(name.length<2||name.length>160||!scopes.length||scopes.some(s=>!PURPOSES.includes(s as Purpose))||!skills.length||Number.isNaN(exp)||exp<=Date.now()||exp>Date.now()+730*86400000)return back('invalid');
  const r=await admin.from('talent_network_partners').insert({name,scopes,allowed_skills:skills,expires_at:new Date(exp).toISOString(),active:true}).select('id').single();
  if(r.error)return back('failed');await audit('partner_created',r.data.id,{scopes:scopes.join(','),skills:skills.join(',')});return back('saved');
 }
 if(action==='deactivate_partner'){
  const id=text('partner_id');if(!isUuid(id))return back('invalid');
  const r=await admin.from('talent_network_partners').update({active:false}).eq('id',id);if(r.error)return back('failed');
  await audit('partner_deactivated',id);return back('saved');
 }
 const cid=text('candidate_id');if(!isUuid(cid))return back('invalid');
 const row=await admin.from('talent_network_candidates').select('*').eq('id',cid).single();if(row.error)return back('failed');
 const c=row.data as Candidate;
 if(action==='outreach'){
  let t;try{t=planOutreach(c,actor,text('channel') as never,text('note'),text('due_at'),randomUUID());}catch(e){return back('blocked_'+(e as Error).message.toLowerCase());}
  if(!['email','phone','event','referral_intro'].includes(t.channel))return back('invalid');
  const r=await admin.from('talent_network_outreach_tasks').insert(t);if(r.error)return back('failed');
  await audit('outreach_planned',cid,{channel:t.channel});return back('saved');
 }
 if(action==='revoke'){
  const p=text('purpose');if(p!=='all'&&!PURPOSES.includes(p as Purpose))return back('invalid');
  const r=await admin.from('talent_network_candidates').update({consents:withdrawConsent(c.consents,p as Purpose|'all')}).eq('id',cid);if(r.error)return back('failed');
  if(p==='all'||p==='contact')await admin.from('talent_network_outreach_tasks').update({status:'cancelled'}).eq('candidate_id',cid).eq('status','pending');
  if(p==='all'||p==='talent_pool'){
   const close=await admin.from('talent_employer_candidate_links').update({
    consent_status:'revoked',revoked_at:new Date().toISOString(),published_at:null,
    changed_by:actor,updated_at:new Date().toISOString()
   }).eq('candidate_id',cid).eq('consent_status','accepted');
   if(close.error)return back('failed');
  }
  await audit('consent_withdrawn',cid,{purpose:p});return back('saved');
 }
 if(action==='suppress'){
  const hashes=[c.email_hash,c.phone_hash].filter(Boolean).map(h=>({contact_hash:h,reason:'withdrawn'}));
  if(hashes.length)await admin.from('talent_network_suppression').upsert(hashes);
  await admin.from('talent_network_outreach_tasks').update({status:'cancelled'}).eq('candidate_id',cid).eq('status','pending');
  const r=await admin.from('talent_network_candidates').update({status:'suppressed',display_name:'Suprimido',skills:[],consents:withdrawConsent(c.consents,'all'),invitation_token_hash:null}).eq('id',cid);
  if(r.error)return back('failed');
  const revokeLinks=await admin.from('talent_employer_candidate_links').update({
   consent_status:'revoked',revoked_at:new Date().toISOString(),published_at:null,
   changed_by:actor,updated_at:new Date().toISOString()
  }).eq('candidate_id',cid).eq('consent_status','accepted');
  if(revokeLinks.error)return back('failed');
  await audit('suppressed',cid);return back('saved');
 }
 if(action==='invite'){
  try {
   const org=text('organization_id');
   const token=await inviteNetwork(org,cid,text('vacancy_id'),text('request_id'));
   const target=new URL('/admin/talent/sourcing',req.url);target.searchParams.set('organization_id',org);target.searchParams.set('result','invited');target.searchParams.set('invite',token);
   return NextResponse.redirect(target,303);
  }catch(e){return back('blocked_'+((e as Error).message).toLowerCase());}
 }
 if(action==='complete_task'){
  const tid=text('task_id');if(!isUuid(tid))return back('invalid');
  const r=await admin.from('talent_network_outreach_tasks').update({status:'done'}).eq('id',tid).eq('candidate_id',cid);if(r.error)return back('failed');
  await audit('outreach_done',cid);return back('saved');
 }
 return new Response(null,{status:400});
}
