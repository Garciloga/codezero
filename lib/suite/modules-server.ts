import 'server-only';
import {createAdminSupabase} from '../admin';
import {FEATURE_KEY} from './modules';
import {isUuid} from '../workspace-sandbox';
export const suiteModulesEnabled=()=>process.env.GARCILOGA_SUITE_MODULES_ENABLED==='1';
/** Trusted server calls only: actor is supplied by the verified server session.
 * Catalog rights supplement existing authorization; they never assign application roles. */
export async function suiteModuleAccess(actor:string,feature:string,organization:string|null=null){
 if(!suiteModulesEnabled()||!isUuid(actor)||!FEATURE_KEY.test(feature)||(organization!==null&&!isUuid(organization)))return false;
 const {data,error}=await createAdminSupabase().rpc('suite_module_access',{p_actor:actor,p_feature:feature,p_org:organization});
 if(error){console.error('SUITE_MODULE_ACCESS_UNAVAILABLE');return false;}
 return data===true;
}
