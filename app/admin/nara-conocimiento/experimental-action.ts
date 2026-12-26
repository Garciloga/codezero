'use server';
import {createServerSupabase} from '../../../lib/supabase-server';
import {requireOwner} from '../../../lib/admin';
import {runExperimentalLabV72,type LabScenario,type LabResult} from '../../../scripts/lib/nara-experimental-lab-v72.mjs';
import reasoning from '../../../docs/nara/reasoning-v9-candidate.json';
import answers from '../../../docs/nara/answers-v11-candidate.json';
import manifest from '../../../docs/nara/v42-index-comparison.json';

export async function runNaraLab(scenario:LabScenario):Promise<{ok:true;result:LabResult}|{ok:false;message:string}>{
 try{
  if(process.env.GARCILOGA_NARA_SITE_BRAIN_ENABLED!=='1')throw Error('DISABLED');
  const supabase=await createServerSupabase();
  const {data:{user}}=await supabase.auth.getUser();
  if(!user)throw Error('UNAUTHORIZED');
  await requireOwner(user.id);
  if(scenario!=='clear'&&scenario!=='obstacle')throw Error('INVALID_SCENARIO');
  return {ok:true,result:runExperimentalLabV72({scenario,reasoning,answers,manifest})};
 }catch{return {ok:false,message:'La simulación no pudo validarse. No se ejecutó ninguna acción operativa.'};}
}
