import 'server-only';
import {getServerUser} from './supabase-server';
import {getInternalAccess} from './internal-access';
import {supportSession} from './support-session';
import {createAdminSupabase} from './admin';
/** AC-07 is off unless explicitly enabled; reads need academic.view, writes are checked per action. */
export const courseEditorEnabled=()=>process.env.GARCILOGA_COURSE_EDITOR==='1';
export async function editorialSession(permission:'academic.view'|'academic.edit'|'academic.approve'='academic.view',enabled=courseEditorEnabled()){
 if(!enabled)return null;
 const auth=await getServerUser();if(auth.error||!auth.data.user)return null;
 if(await supportSession())return null; // Impersonated support sessions never edit content.
 const access=await getInternalAccess(auth.data.user.id);if(!access.staff||!access.permissions.has(permission))return null;
 return {user:auth.data.user,access,admin:createAdminSupabase()};
}
