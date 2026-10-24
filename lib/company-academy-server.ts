import 'server-only';
import {createAdminSupabase} from './admin';
import {workspaceUser} from './workspace-server';
import {findTrainingActivity} from './role-training-content';
/** B3.3: who may edit (owner/admin or can_brand), read with the service client after the session check. */
export async function academyEditor(org:string){
 const session=await workspaceUser();if(!session)return null;
 const admin=createAdminSupabase();
 const m=await admin.from('organization_memberships').select('role,active,can_brand').eq('organization_id',org).eq('user_id',session.user.id).maybeSingle();
 if(m.error||!m.data?.active||!(['owner','admin'].includes(m.data.role)||m.data.can_brand))return null;
 return {session,admin,role:m.data.role as string};
}
/** Same deep link the "next step" card uses for catalog activities. */
export function activityHref(org:string,contentKey:string){
 const a=findTrainingActivity(contentKey);
 return a?`/role-training?organization_id=${org}&route=${a.route==='common'?'customer_success':a.route}&activity=${a.key}`:`/role-training?organization_id=${org}`;
}
