import 'server-only';
import type {organizationView} from './organization-server';
import {growthAdvancedEnabled} from './growth-suite/advanced-feature';
import {parseMeetingUrl} from './growth-suite/one-on-one-model';
import {personEvidenceTimeline,scopedMeeting,scopedMentoringPairs,type PersonDossier,type PersonEvidenceRow} from './enterprise-person-dossier';

type Session=NonNullable<Awaited<ReturnType<typeof organizationView>>>;
/** Must be called AFTER PersonPage's per-person authorization check.
 * Never use admin/service role to read meetings, histories or mentorships. */
export async function loadEnterprisePersonDossier(session:Session,org:string,memberId:string,asOf:string):Promise<PersonDossier|null>{
 if(session.organization.id!==org||!session.people.some(p=>p.user_id===memberId&&p.active)||
   !['owner','admin','manager','supervisor'].includes(session.own.role))return null;
 const viewer=session.user.id;
 const start=new Date(Date.UTC(Number(asOf.slice(0,4)),Number(asOf.slice(5,7))-24,1)).toISOString();
 const result:PersonDossier={
  organizationId:org,memberId,viewerId:viewer,asOf,
  evidence:{status:'unavailable',incomplete:false,months:personEvidenceTimeline([],org,memberId,asOf)},
  plans:{status:'unavailable',incomplete:false,rows:[]},
  oneOnOnes:{status:'disabled',rows:[]},mentoring:{status:'disabled',rows:[]}
 };
 const [reviews,plans]=await Promise.allSettled([
  session.supabase.from('learning_evidence_history')
   .select('id,organization_id,user_id,observed_at,review_source,kind,critical_errors,competency_scores',{count:'exact'})
   .eq('organization_id',org).eq('user_id',memberId).gte('observed_at',start).lte('observed_at',asOf)
   .order('observed_at',{ascending:false}).limit(800),
  session.supabase.from('learning_development_plans')
   .select('id,organization_id,user_id,state,created_at,due_at',{count:'exact'})
   .eq('organization_id',org).eq('user_id',memberId).lte('created_at',asOf)
   .order('created_at',{ascending:false}).limit(15)
 ]);
 if(reviews.status==='fulfilled'&&!reviews.value.error){
  const rows=(reviews.value.data??[]) as PersonEvidenceRow[];
  result.evidence={status:'ready',incomplete:reviews.value.count===null||reviews.value.count>rows.length,
   months:personEvidenceTimeline(rows,org,memberId,asOf)};
 }
 if(plans.status==='fulfilled'&&!plans.value.error){
  const rows=(plans.value.data??[]).filter(p=>p.organization_id===org&&p.user_id===memberId)
   .map(p=>({id:p.id,state:p.state,created_at:p.created_at,due_at:p.due_at}));
  result.plans={status:'ready',incomplete:plans.value.count===null||plans.value.count>rows.length,rows};
 }
 if(!growthAdvancedEnabled())return result;
 const [meetings,pairs]=await Promise.allSettled([
  session.supabase.from('suite_one_on_ones')
   .select('id,organization_id,employee_id,manager_id,starts_at,status,meeting_url')
   .eq('organization_id',org).or('employee_id.eq.'+memberId+',manager_id.eq.'+memberId)
   .order('starts_at',{ascending:false}).limit(60),
  session.supabase.from('mentoring_pairs')
   .select('id,organization_id,mentor_id,mentee_id,mentor_accepted_at,mentee_accepted_at,ended_at')
   .eq('organization_id',org).or('mentor_id.eq.'+viewer+',mentee_id.eq.'+viewer)
   .limit(100)
 ]);
 if(meetings.status==='fulfilled'&&!meetings.value.error){
  result.oneOnOnes={status:'ready',rows:scopedMeeting(meetings.value.data??[],org,memberId,viewer).map(m=>({
   id:m.id,starts_at:m.starts_at,status:m.status,
   meeting_url:parseMeetingUrl(m.meeting_url)||''
  }))};
 }else result.oneOnOnes={status:'unavailable',rows:[]};
 if(pairs.status==='rejected'||pairs.value.error){
  result.mentoring={status:'unavailable',rows:[]};return result;
 }
 const matching=scopedMentoringPairs(pairs.value.data??[],org,memberId,viewer);
 if(!matching.length){result.mentoring={status:'ready',rows:[]};return result;}
 const sessions=await session.supabase.from('suite_mentoring_sessions')
  .select('id,pair_id,scheduled_at,state')
  .eq('organization_id',org).in('pair_id',matching.map(p=>p.id))
  .order('scheduled_at',{ascending:false}).limit(40);
 if(sessions.error)result.mentoring={status:'unavailable',rows:[]};
 else{
  const ids=new Set(matching.map(p=>p.id));
  result.mentoring={status:'ready',rows:(sessions.data??[]).filter(s=>ids.has(s.pair_id))
   .slice(0,12).map(s=>({id:s.id,scheduled_at:s.scheduled_at,state:s.state}))};
 }
 return result;
}
