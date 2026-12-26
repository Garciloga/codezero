/** Pure authorization policy for enterprise team-position assignment.
 * Only a manager may assign another member; even a manager cannot assign self.
 * A legacy route may not submit/issue training for a company employee because
 * legacy activities are not guaranteed to belong to the assigned position.
 * RPC/organization-access/RLS checks must still be performed by the server.
 */
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ASSIGNERS=new Set(['owner','admin','manager','supervisor']);
export function legacyOrganizationAction({action,actorId,targetId,membership}){
 if(!ID.test(actorId??'')||!membership||membership.user_id!==actorId
    ||!ID.test(membership.organization_id??'')||membership.active!==true)
  return Object.freeze({allowed:false,reason:'MEMBERSHIP_REQUIRED'});
 if(action==='submit'||action==='diploma')
  return Object.freeze({allowed:false,reason:'POSITION_ROUTE_ONLY'});
 if(action==='position'){
  if(!ID.test(targetId??'')||targetId===actorId)
   return Object.freeze({allowed:false,reason:'SELF_ASSIGNMENT_FORBIDDEN'});
  if(!ASSIGNERS.has(membership.role))
   return Object.freeze({allowed:false,reason:'MANAGER_REQUIRED'});
  return Object.freeze({allowed:true,reason:'MANAGER_ASSIGNMENT_REQUIRES_RPC'});
 }
 // Legacy company-wide profile changes and assignments must be limited to
 // authorized leaders even before the original RPC checks its permissions.
 if(['profile','weekly_assign','reinforce'].includes(action)){
  if(!ASSIGNERS.has(membership.role))
   return Object.freeze({allowed:false,reason:'MANAGER_REQUIRED'});
  return Object.freeze({allowed:true,reason:'MANAGER_ACTION_REQUIRES_RPC'});
 }
 return Object.freeze({allowed:false,reason:'UNSUPPORTED_COMPANY_ACTION'});
}
