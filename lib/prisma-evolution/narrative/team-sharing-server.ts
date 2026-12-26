import 'server-only';
import {workspaceUser} from '../../workspace-server';
import {createAdminSupabase} from '../../admin';
import {prismaSeasonsEnabled} from './server';
import {prismaAnalyticsEnabled} from '../../detroid/prisma-analytics-server';
import {projectSharedIndividualSeasonMap} from '../../detroid/team-decision-map';
import {PRISMA_ARC} from './arc';
import {versionResolver} from './history';
import type {StoredAttempt} from './season-service';

const UUID=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const ATTEMPT=/^[A-Za-z0-9_-]{1,100}$/;

/** Explicit opt-in remains OFF until migration/QA/manager review are verified. */
export function individualTeamMapEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_PRISMA_TEAM_INDIVIDUAL_MAP==='1'&&
   prismaSeasonsEnabled(env)&&prismaAnalyticsEnabled(env);
}
export function validSeasonShareInput(org:string,attempt:string){
 return UUID.test(org)&&ATTEMPT.test(attempt)&&!['constructor','prototype','__proto__'].includes(attempt);
}
function secureError(error:{code?:string}|null){
 if(error?.code==='42501'||error?.code==='P0002')throw Error('NOT_FOUND');
 if(error)throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
}

export async function ownerShareStatus(org:string,attempt:string) {
 if(!individualTeamMapEnabled()||!validSeasonShareInput(org,attempt))throw Error('NOT_FOUND');
 const s=await workspaceUser();if(!s)throw Error('UNAUTHENTICATED');
 // Status must also be owner-only: validate ownership using existing owner store.
 const owned=await createAdminSupabase().rpc('prisma_season_attempt_store',{
   p_actor:s.user.id,p_action:'read',p_id:attempt,p_expected:null,p_attempt:null,
 });
 secureError(owned.error);
 if(owned.data?.attempt?.ownerId!==s.user.id)throw Error('NOT_FOUND');
 const {data,error}=await createAdminSupabase().rpc('prisma_season_team_share_status',{
   p_actor:s.user.id,p_org:org,p_attempt:attempt,
 });
 secureError(error);
 return {enabled:data===true};
}

export async function ownerSetShare(org:string,attempt:string,enabled:boolean){
 if(!individualTeamMapEnabled()||!validSeasonShareInput(org,attempt)||typeof enabled!=='boolean')
   throw Error('NOT_FOUND');
 const s=await workspaceUser();if(!s)throw Error('UNAUTHENTICATED');
 const {data,error}=await createAdminSupabase().rpc('prisma_season_team_share_manage',{
   p_actor:s.user.id,p_org:org,p_attempt:attempt,p_enable:enabled,
 });
 secureError(error);
 const after=await workspaceUser();
 if(!after||after.user.id!==s.user.id)throw Error('NOT_FOUND');
 return {enabled:data===true};
}

async function readContext(){
 if(!individualTeamMapEnabled())throw Error('NOT_FOUND');
 const s=await workspaceUser();if(!s)throw Error('UNAUTHENTICATED');
 return s;
}

export async function sharedSeasonList(org:string,member:string){
 if(!UUID.test(org)||!UUID.test(member))throw Error('NOT_FOUND');
 const s=await readContext();
 const {data,error}=await createAdminSupabase().rpc('prisma_season_team_share_list',{
  p_actor:s.user.id,p_org:org,p_member:member,p_limit:20,
 });
 secureError(error);
 if(!Array.isArray(data))throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
 const list=data.filter((x:unknown):x is {id:string;updatedAt:string}=>!!x&&typeof x==='object'&&
   'id' in x&&typeof x.id==='string'&&ATTEMPT.test(x.id)&&
   'updatedAt' in x&&typeof x.updatedAt==='string');
 if(list.length!==data.length)throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
 const refreshed=await workspaceUser();
 if(!refreshed||refreshed.user.id!==s.user.id)throw Error('NOT_FOUND');
 // A second DB call protects against authorization revocation during a long read.
 const check=await createAdminSupabase().rpc('prisma_season_team_share_list',{
   p_actor:s.user.id,p_org:org,p_member:member,p_limit:20,
 });
 secureError(check.error);
 if(!Array.isArray(check.data))throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
 const allowed=new Set(check.data.map((x:{id:string})=>x.id));
 return list.filter(x=>allowed.has(x.id));
}

export async function readSharedSeasonMap(org:string,member:string,attempt:string){
 if(!validSeasonShareInput(org,attempt)||!UUID.test(member))throw Error('NOT_FOUND');
 const s=await readContext();
 const admin=createAdminSupabase();
 // One SQL operation verifies active membership, manager hierarchy and owner
 // consent, then reads only the owner's selected personal attempt.
 const first=await admin.rpc('prisma_season_team_share_read',{
   p_actor:s.user.id,p_org:org,p_member:member,p_attempt:attempt,p_check_only:false,
 });
 secureError(first.error);
 const a=first.data as StoredAttempt|null;
 if(!a||a.ownerId!==member||a.attemptId!==attempt||
    !Array.isArray(a.runs)||!Number.isSafeInteger(a.revision))throw Error('NOT_FOUND');
 const name=await admin.from('organization_memberships')
   .select('display_name').eq('organization_id',org).eq('user_id',member)
   .eq('active',true).maybeSingle();
 if(name.error||!name.data)throw Error('NOT_FOUND');
 const snapshot=projectSharedIndividualSeasonMap(a,
   (name.data.display_name?.trim()||'Integrante del equipo').slice(0,100),
   PRISMA_ARC,versionResolver());
 const fresh=await workspaceUser();
 if(!fresh||fresh.user.id!==s.user.id)throw Error('NOT_FOUND');
 const check=await admin.rpc('prisma_season_team_share_read',{
   p_actor:s.user.id,p_org:org,p_member:member,p_attempt:attempt,p_check_only:true,
 });
 secureError(check.error);
 if(check.data?.authorized!==true||Number(check.data.revision)!==a.revision)
   throw Error('NOT_FOUND');
 return snapshot;
}

/** The employee chooses which organization can see each attempt. Default: none. */
export async function ownerShareOrganizations(attempt:string){
 if(!individualTeamMapEnabled()||!ATTEMPT.test(attempt))throw Error('NOT_FOUND');
 const s=await workspaceUser();if(!s)throw Error('UNAUTHENTICATED');
 const admin=createAdminSupabase();
 const record=await admin.rpc('prisma_season_attempt_store',{
   p_actor:s.user.id,p_action:'read',p_id:attempt,p_expected:null,p_attempt:null,
 });
 secureError(record.error);
 if(record.data?.attempt?.ownerId!==s.user.id)throw Error('NOT_FOUND');
 const membership=await s.supabase.from('organization_memberships')
   .select('organization_id,display_name').eq('user_id',s.user.id)
   .eq('active',true).limit(30);
 if(membership.error)throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
 const rows=membership.data??[];
 const organizations=await Promise.all(rows.map(async m=>{
   const org=await s.supabase.from('organizations').select('id,name')
     .eq('id',m.organization_id).eq('active',true).maybeSingle();
   if(org.error)throw Error('TEAM_SHARE_STORE_UNAVAILABLE');
   if(!org.data)return null;
   const share=await admin.rpc('prisma_season_team_share_status',{
    p_actor:s.user.id,p_org:org.data.id,p_attempt:attempt,
   });
   secureError(share.error);
   return {id:org.data.id,name:org.data.name,enabled:share.data===true};
 }));
 const fresh=await workspaceUser();
 if(!fresh||fresh.user.id!==s.user.id)throw Error('NOT_FOUND');
 return organizations.filter((v):v is {id:string;name:string;enabled:boolean}=>v!==null);
}
