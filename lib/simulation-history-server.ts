import 'server-only';
import type {workspaceUser} from './workspace-server';
import {simulationHistory,type SimulationHistory} from './simulation-history';
export async function loadSimulationHistory(session:NonNullable<Awaited<ReturnType<typeof workspaceUser>>>):Promise<SimulationHistory>{
 const result=await session.supabase.from('activity_attempts').select('id,user_id,activity_key,activity_kind,content_version,correct,total,created_at').eq('user_id',session.user.id).eq('activity_kind','situation_sim').order('created_at',{ascending:false}).order('id',{ascending:false}).limit(20);
 return result.error?{available:false,items:[]}:simulationHistory(result.data??[],session.user.id);
}
