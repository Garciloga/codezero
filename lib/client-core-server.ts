import 'server-only';
import {createAdminSupabase,requireAdmin} from './admin';
import {getServerUser} from './supabase-server';
import {companyContext} from './company-server';
import {isUuid} from './workspace-sandbox';
export async function clientOperator(){
 const {data:{user}}=await getServerUser();if(!user)return null;
 try{return {user,profile:await requireAdmin(user.id)};}catch{return null;}
}
export async function clientScope(org:string){
 if(!isUuid(org))return null;
 const operator=await clientOperator();if(operator)return operator;
 const company=await companyContext(org);return company?.manager?company:null;
}
export async function clientRpc(name:string,args:Record<string,unknown>){
 const result=await createAdminSupabase().rpc(name,args);
 if(result.error)throw Error('CLIENT_DATA_UNAVAILABLE');
 return result.data;
}
