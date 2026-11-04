import {suiteLeadIntake} from '../../../../lib/suite-lead-intake';
import {suiteLeadConfig} from '../../../../lib/suite-leads-server';
import {createAdminSupabase} from '../../../../lib/admin';
import {consumeRateLimit} from '../../../../lib/rate-limit';
export async function POST(req:Request){
 const config=suiteLeadConfig();if(!config)return new Response(null,{status:503});
 return suiteLeadIntake(req,{...config,consume:async(key,limit)=>(await consumeRateLimit(key,limit,3600)).allowed,
 save:async(lead,key)=>{const {error}=await createAdminSupabase().rpc('capture_suite_lead',{p_actor:config.actor,p_request_key:key,p_company:lead.company,p_name:lead.name,p_email:lead.email,p_solution:lead.solution,p_origin:lead.origin});if(error)throw Error('CRM_CAPTURE_UNAVAILABLE');}});
}
