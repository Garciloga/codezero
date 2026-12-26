import 'server-only';
import {workspaceUser} from '../../workspace-server';
import {createAdminSupabase} from '../../admin';
import {detroidEnabled} from '../server';
import {corporateAnalyticsService} from './analytics';
import {supabaseSealedAnalyticsSource} from './supabase-laboratory-store';
import type {LaboratoryAccessSnapshot,LaboratoryAccessSource} from './contracts';

export function prismaLaboratoryEnabled(env:Record<string,string|undefined>=process.env){
 return env.CODEZERO_DETROID_LABORATORY==='1'&&detroidEnabled(env);
}
/** Read-only corporate composition. Every authorization resolves a fresh session
 * and live SQL snapshot. Mutation/editorial surfaces remain closed until their
 * corresponding product workflows are integrated and reviewed.
 */
export async function corporatePrismaSession(){
 if(!prismaLaboratoryEnabled())return null;
 const session=await workspaceUser();if(!session)return null;
 const actorId=session.user.id,db=createAdminSupabase();
 const access:LaboratoryAccessSource={async loadAccessSnapshot(userId,organizationId){
  const fresh=await workspaceUser();
  if(userId!==actorId||fresh?.user.id!==actorId)return null;
  const {data,error}=await db.rpc('detroid_laboratory_access_snapshot',{p_actor:actorId,p_org:organizationId});
  if(error)throw Error('LAB_ACCESS_UNAVAILABLE');
  return data as LaboratoryAccessSnapshot|null;
 }};
 const source=supabaseSealedAnalyticsSource({rpc:async(name,args)=>{
  const {data,error}=await db.rpc(name,args);return {data,error};
 }},actorId);
 return {actorId,analytics:corporateAnalyticsService({access,source})};
}
