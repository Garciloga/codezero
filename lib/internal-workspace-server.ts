import 'server-only';
import {getServerUser} from './supabase-server';
import {getInternalAccess} from './internal-access';
import {internalCenterEnabled} from './internal-feature';
import {WORKSPACES,type WorkspaceKey} from './internal-workspaces';
export async function workspaceSession(module:WorkspaceKey,write=false){
 if(!internalCenterEnabled())return null;
 const {data:{user}}=await getServerUser();if(!user)return null;
 const access=await getInternalAccess(user.id);
 if(!access.staff||!access.permissions.has(WORKSPACES[module].permission))return null;
 if(write&&(module==='audit'||module==='support'&&!access.permissions.has('support.reply')))return null;
 return {user,access};
}
