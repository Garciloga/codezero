import {workspaceUser} from '../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {isUuid,trustedWorkspaceMutation} from '../../../../lib/workspace-sandbox';
import {growthAdvancedEnabled} from '../../../../lib/growth-suite/advanced-feature';
import {activeMentoringPair,mentoringSessionActionAllowed,mentoringSessionDate,type MentoringPair,type MentoringSession} from '../../../../lib/growth-suite/mentoring-sessions';
import {boundedForm} from '../../../../lib/bounded-form';
import {consumeRateLimit} from '../../../../lib/rate-limit';

export async function POST(req:Request){
 if(!growthAdvancedEnabled())return new Response(null,{status:404});
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const s=await workspaceUser();if(!s)return new Response(null,{status:401});
 const limit=await consumeRateLimit('mentoring-sessions:'+s.user.id,18,600);
 if(!limit.allowed)return new Response(null,{status:429});
 const form=await boundedForm(req,14000).catch(()=>null);if(!form)return new Response(null,{status:400});
 const org=String(form.get('organization_id')??''),pairId=String(form.get('pair_id')??'');
 const action=String(form.get('action')??'');
 if(!isUuid(org)||!isUuid(pairId))return new Response(null,{status:400});
 const fromSuite=form.get('return_to')==='suite360'&&action==='propose';
 const url=new URL('/teams/'+org+(fromSuite?'/suite-360':'/mentoring-sessions'),req.url);
 if(fromSuite){url.searchParams.set('vista','operacion');url.searchParams.set('op','mentor');}
 const done=(ok:boolean)=>{url.searchParams.set(ok?'done':'error',ok?'saved':'SAVE_FAILED');return Response.redirect(url,303);};
 const admin=createAdminSupabase(),actor=s.user.id;
 const pairResult=await admin.from('mentoring_pairs')
  .select('id,organization_id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
  .eq('id',pairId).eq('organization_id',org).maybeSingle();
 const pair=pairResult.data as MentoringPair|null;
 if(pairResult.error||!pair||!activeMentoringPair(pair,actor,org))return new Response(null,{status:403});
 // Both consenting participants must still have active membership; no service role IDOR.
 const members=await admin.from('organization_memberships').select('user_id').eq('organization_id',org)
  .eq('active',true).in('user_id',[pair.mentor_id,pair.mentee_id]);
 if(members.error||new Set((members.data??[]).map(x=>x.user_id)).size!==2)return new Response(null,{status:403});
 if(action==='propose'){
  const date=mentoringSessionDate(String(form.get('scheduled_at')??''));
  const agenda=String(form.get('agenda')??'').trim();
  if(!date||agenda.length<10||agenda.length>1800)return new Response(null,{status:400});
  const r=await admin.from('suite_mentoring_sessions').insert({
   organization_id:org,pair_id:pairId,created_by:actor,scheduled_at:date,agenda,state:'proposed'
  });
  return done(!r.error);
 }
 const id=String(form.get('session_id')??''),revision=Number(form.get('revision'));
 if(!isUuid(id)||!Number.isSafeInteger(revision)||revision<1)return new Response(null,{status:400});
 const existing=await admin.from('suite_mentoring_sessions').select('id,organization_id,pair_id,created_by,scheduled_at,agenda,state,summary,revision')
  .eq('id',id).eq('organization_id',org).eq('pair_id',pairId).maybeSingle();
 if(existing.error||!existing.data)return new Response(null,{status:404});
 const row=existing.data as MentoringSession;
 if(row.revision!==revision||!mentoringSessionActionAllowed(pair,row,actor,action))return new Response(null,{status:409});
 let summary=row.summary;let state:MentoringSession['state']=row.state;
 if(action==='accept')state='accepted';
 if(action==='cancel')state='cancelled';
 if(action==='complete')state='completed';
 if(action==='summarize'){
  summary=String(form.get('summary')??'').trim();
  if(summary.length<10||summary.length>2500)return new Response(null,{status:400});
 }
 const updated=await admin.from('suite_mentoring_sessions').update({state,summary,revision:revision+1,updated_at:new Date().toISOString()})
  .eq('id',id).eq('organization_id',org).eq('pair_id',pairId)
  .eq('revision',revision).eq('state',row.state).select('id').maybeSingle();
 return done(!updated.error&&Boolean(updated.data));
}
