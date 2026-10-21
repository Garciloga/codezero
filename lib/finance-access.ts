import 'server-only';
import {getServerUser} from './supabase-server';
import {getInternalAccess} from './internal-access';
import {supportSession} from './support-session';
import {createAdminSupabase} from './admin';
export const financeEnabled=()=>process.env.GARCILOGA_FINANCE_ENABLED==='1'||process.env.GARCILOGA_INTERNAL_CENTER_ENABLED==='1';
export async function financeSession(permission:'finance.view'|'finance.write'|'finance.export'='finance.view'){
 if(!financeEnabled())return null;
 const auth=await getServerUser();if(auth.error||!auth.data.user)return null;
 if(await supportSession())return null;
 const access=await getInternalAccess(auth.data.user.id);if(!access.permissions.has(permission))return null;
 return {user:auth.data.user,access,admin:createAdminSupabase()};
}
