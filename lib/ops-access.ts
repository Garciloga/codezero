import 'server-only';
import {getServerUser} from './supabase-server';
import {getInternalAccess} from './internal-access';
import {supportSession} from './support-session';
import {createAdminSupabase} from './admin';
import {internalCenterEnabled} from './internal-feature';
/** Operations panel: owner or engineering staff, active account, never inside a support session. */
export async function opsSession(){
 if(!internalCenterEnabled())return null;
 const auth=await getServerUser();if(auth.error||!auth.data.user)return null;
 if(await supportSession())return null;
 const access=await getInternalAccess(auth.data.user.id);if(!access.owner&&!access.permissions.has('engineering.view'))return null;
 return {user:auth.data.user,access,admin:createAdminSupabase()};
}
