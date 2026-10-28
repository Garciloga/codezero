/** P0 sandbox-only enforcement while existing position RPC/RLS is reconciled.
 * Caller MUST load active membership from authenticated user_id and organization_id.
 */
export function positionLockEnabled(env=process.env){
 return env.CODEZERO_ENVIRONMENT==='sandbox'&&env.VERCEL_ENV!=='production'&&env.GARCILOGA_P0_POSITION_LOCK==='1';
}
export function assignedPositionAccess({organizationId,userId,membership,positionKey}){
 const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 if(!uuid.test(organizationId??'')||!uuid.test(userId??'')||!membership||membership.active!==true||membership.user_id!==userId||membership.organization_id!==organizationId||typeof membership.learning_position_key!=='string'||!/^[a-z][a-z0-9_]{1,79}$/.test(membership.learning_position_key)) return Object.freeze({authorized:false,positionKey:null});
 const allowed=typeof positionKey==='string'&&positionKey===membership.learning_position_key;
 return Object.freeze({authorized:allowed,positionKey:membership.learning_position_key});
}
