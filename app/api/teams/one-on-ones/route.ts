import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {performanceReviewsEnabled} from '../../../../lib/perf/feature';
import {nextOneOnOneAction,oneOnOneDate,parseMeetingUrl,type Meeting} from '../../../../lib/growth-suite/one-on-one-model';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const limit=await consumeRateLimit('one-on-ones:'+s.user.id,25,600);if(!limit.allowed)return new Response(null,{status:429});
 const f=await boundedForm(req,16000).catch(()=>null);if(!f)return new Response(null,{status:400});
 const org=String(f.get('organization_id')??'');if(!isUuid(org))return new Response(null,{status:400});
 const fromSuite=f.get('return_to')==='suite360';
 const fromPerformance=f.get('return_to')==='performance';
 if(fromPerformance){
  if(!performanceReviewsEnabled())return new Response(null,{status:404});
  const access=await s.supabase.rpc('has_module_access',{p_org:org,p_entitlement:'performance_reviews'});
  if(access.error||access.data!==true)return new Response(null,{status:403});
 }
 const url=new URL(fromPerformance?'/desempeno/1-a-1':'/teams/'+org+(fromSuite?'/suite-360':'/one-on-ones'),req.url);
 if(fromPerformance)url.searchParams.set('empresa',org);
 if(fromSuite)url.searchParams.set('vista','operacion');
 if(fromSuite)url.searchParams.set('op','meeting');
 const done=(ok:boolean)=>{url.searchParams.set(ok?'done':'error',ok?'saved':'SAVE_FAILED');return Response.redirect(url,303)};
 const admin=createAdminSupabase(),actor=s.user.id,action=String(f.get('action')??'');
 const own=await admin.from('organization_memberships').select('reports_to,active')
  .eq('organization_id',org).eq('user_id',actor).eq('active',true).maybeSingle();
 if(own.error||!own.data)return new Response(null,{status:403});
 if(action==='propose'){
  const other=String(f.get('other_id')??''),when=oneOnOneDate(String(f.get('starts_at')??''));
  const agenda=String(f.get('agenda')??'').trim(),meetingUrl=parseMeetingUrl(f.get('meeting_url')??'');
  if(!isUuid(other)||other===actor||!when||meetingUrl===null||agenda.length<10||agenda.length>2000)return new Response(null,{status:400});
  const candidate=await admin.from('organization_memberships').select('user_id,reports_to,active')
   .eq('organization_id',org).eq('user_id',other).eq('active',true).maybeSingle();
  if(candidate.error||!candidate.data)return new Response(null,{status:403});
  // Explicit reporting-line relationship; arbitrary company coworkers cannot be scheduled as their manager.
  const employee=own.data.reports_to===other?actor:candidate.data.reports_to===actor?other:null;
  const manager=employee===actor?other:employee===other?actor:null;
  if(!employee||!manager)return new Response(null,{status:403});
  const {error}=await admin.from('suite_one_on_ones').insert({
   organization_id:org,employee_id:employee,manager_id:manager,created_by:actor,starts_at:when,agenda,meeting_url:meetingUrl,status:'proposed'
  });return done(!error);
 }
 const id=String(f.get('meeting_id')??''),revision=Number(f.get('revision'));
 if(!isUuid(id)||!Number.isSafeInteger(revision)||revision<1)return new Response(null,{status:400});
 const record=await admin.from('suite_one_on_ones')
  .select('id,organization_id,employee_id,manager_id,created_by,starts_at,status,agenda,agreements,meeting_url,revision,created_at,updated_at')
  .eq('organization_id',org).eq('id',id).maybeSingle();
 if(record.error||!record.data)return new Response(null,{status:404});
 const m=record.data as Meeting;
 if(m.revision!==revision||!nextOneOnOneAction(m,actor,action))return new Response(null,{status:409});
 const peer=actor===m.employee_id?m.manager_id:m.employee_id;
 const peerStatus=await admin.from('organization_memberships').select('active,reports_to')
  .eq('organization_id',org).eq('user_id',peer).eq('active',true).maybeSingle();
 if(peerStatus.error||!peerStatus.data)return new Response(null,{status:403});
 if(actor===m.employee_id&&own.data.reports_to!==m.manager_id)return new Response(null,{status:403});
 if(actor===m.manager_id&&peerStatus.data.reports_to!==m.manager_id)return new Response(null,{status:403});
 let status=m.status,agreements=m.agreements,meetingUrl=m.meeting_url;
 if(action==='accept')status='accepted';
 if(action==='cancel')status='cancelled';
 if(action==='complete')status='completed';
 if(action==='set_link'){
  const proposed=parseMeetingUrl(f.get('meeting_url')??'');
  if(proposed===null)return new Response(null,{status:400});
  meetingUrl=proposed;
 }
 if(action==='set_agreements'){
  agreements=String(f.get('agreements')??'').trim();
  if(agreements.length<10||agreements.length>4000)return new Response(null,{status:400});
 }
 const updated=await admin.from('suite_one_on_ones').update({status,agreements,meeting_url:meetingUrl,revision:m.revision+1,updated_at:new Date().toISOString()})
  .eq('organization_id',org).eq('id',id).eq('revision',revision).eq('status',m.status).select('id').maybeSingle();
 return done(!updated.error&&Boolean(updated.data));
}
