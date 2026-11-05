import 'server-only';
import {createAdminSupabase} from './admin';
import {workspaceUser} from './workspace-server';
import {isUuid} from './workspace-sandbox';

export type FreeWorkSession={
 id:string;organization_id:string;user_id:string;clock_in_at:string;clock_out_at:string|null;
 break_started_at:string|null;break_seconds:number;work_note:string|null
};
export type FreeLeave={
 id:string;user_id:string;category:'vacation'|'personal'|'other';starts_on:string;ends_on:string;
 status:'pending'|'approved'|'rejected';requested_at:string;note:string|null
};
export function freeWorkedMinutes(s:FreeWorkSession,now=Date.now()){
 const start=Date.parse(s.clock_in_at);
 const end=s.clock_out_at?Date.parse(s.clock_out_at):now;
 const activeBreak=s.break_started_at?Math.max(0,(now-Date.parse(s.break_started_at))/1000):0;
 return Math.max(0,Math.floor((end-start)/60000-(s.break_seconds+activeBreak)/60));
}
export function freeMinutesLabel(minutes:number){
 return Math.floor(minutes/60)+' h '+String(minutes%60).padStart(2,'0')+' min';
}
/** All reads use service role *after* verifying active membership (Free or converted paid).
 * Converted organizations expose an immutable historical archive, never a Free write.
 */
export async function freeTimeContextForCurrentUser(orgId:string){
 if(!isUuid(orgId))return null;
 const session=await workspaceUser();
 if(!session)return null;
 const db=createAdminSupabase();
 const {data:org,error:orgError}=await db.from('free_organizations')
  .select('id,name,owner_id,active,upgraded_organization_id').eq('id',orgId).maybeSingle();
 if(orgError||!org)return null;
 const {data:freeMembership}=await db.from('free_organization_memberships')
  .select('role').eq('organization_id',orgId).eq('user_id',session.user.id).maybeSingle();
 let authorized=Boolean(org.active&&freeMembership);
 if(!org.active&&org.upgraded_organization_id===org.id){
  const {data:paid}=await db.from('organization_memberships')
   .select('role').eq('organization_id',org.id).eq('user_id',session.user.id).eq('active',true).maybeSingle();
  authorized=Boolean(paid);
 }
 if(!authorized)return null;
 const isOwner=org.owner_id===session.user.id;
 const from=new Date(Date.now()-30*86400_000).toISOString();
 const ownQ=db.from('free_work_sessions')
  .select('id,organization_id,user_id,clock_in_at,clock_out_at,break_started_at,break_seconds,work_note')
  .eq('organization_id',orgId).eq('user_id',session.user.id)
  .or('clock_out_at.is.null,clock_in_at.gte.'+from).order('clock_in_at',{ascending:false}).limit(200);
 const teamQ=isOwner?db.from('free_work_sessions')
  .select('id,organization_id,user_id,clock_in_at,clock_out_at,break_started_at,break_seconds,work_note')
  .eq('organization_id',orgId).or('clock_out_at.is.null,clock_in_at.gte.'+from)
  .order('clock_in_at',{ascending:false}).limit(600):Promise.resolve({data:[],error:null});
 // Never fetch another employee's absence notes through the privileged client
 // unless the verified actor is the organization's owner.
 const scopedLeave=db.from('free_time_off_requests')
  .select('id,user_id,category,starts_on,ends_on,status,requested_at,note')
  .eq('organization_id',orgId);
 const leaveQ=(isOwner?scopedLeave:scopedLeave.eq('user_id',session.user.id))
  .order('requested_at',{ascending:false}).limit(100);
 const membersQ=isOwner?db.from('free_organization_memberships')
  .select('user_id,display_name,role').eq('organization_id',orgId):Promise.resolve({data:[],error:null});
 const [own,team,leave,members]=await Promise.all([ownQ,teamQ,leaveQ,membersQ]);
 if(own.error||team.error||leave.error||members.error)throw Error('FREE_TIME_UNAVAILABLE');
 return {session,organization:org,isOwner,canWrite:org.active,
  ownSessions:(own.data??[]) as FreeWorkSession[],
  teamSessions:(team.data??[]) as FreeWorkSession[],
  ownLeave:(leave.data??[]).filter(l=>l.user_id===session.user.id) as FreeLeave[],
  teamLeave:isOwner?(leave.data??[]) as FreeLeave[]:[],
  members:members.data??[]};
}
