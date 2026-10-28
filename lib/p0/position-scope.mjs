/** Assigned position must filter API reads/writes and DB/RLS, not just menus. */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function authorizedPositionScope(assignment,identity){
 if(!assignment||!identity||!UUID.test(identity.userId??'')||!UUID.test(identity.organizationId??'')||assignment.userId!==identity.userId||assignment.organizationId!==identity.organizationId||assignment.active!==true||identity.membershipActive!==true||typeof assignment.positionKey!=='string'||!/^[a-z][a-z0-9_]{1,79}$/.test(assignment.positionKey))return null;
 return Object.freeze({organizationId:identity.organizationId,userId:identity.userId,positionKey:assignment.positionKey});
}
export function isPositionActivityAllowed(scope,activity){
 return Boolean(scope&&activity&&activity.status==='published'&&typeof activity.positionKey==='string'&&activity.positionKey===scope.positionKey);
}
export function filterAssignedPositionActivities(scope,activities){
 if(!Array.isArray(activities))throw Error('INVALID_POSITION_ACTIVITIES');
 return activities.filter(item=>isPositionActivityAllowed(scope,item));
}
