/**
 * Fail-closed authorization for the legacy learning review dashboard.
 * The caller supplies a server-verified platform role and a membership
 * fetched for the authenticated user. This does not replace RLS.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MANAGERS=new Set(['owner','admin','manager','supervisor']);
export function learningReviewerAccess({platformRole,organizationId,membership,userId}){
 if(!UUID.test(userId??''))return Object.freeze({allowed:false,scope:null});
 if(organizationId===null){
  return Object.freeze({allowed:platformRole==='owner'||platformRole==='admin',scope:null});
 }
 if(!UUID.test(organizationId??''))return Object.freeze({allowed:false,scope:null});
 if(platformRole==='owner'||platformRole==='admin')
  return Object.freeze({allowed:true,scope:organizationId});
 if(!membership||membership.active!==true||membership.user_id!==userId
    ||membership.organization_id!==organizationId||!MANAGERS.has(membership.role))
  return Object.freeze({allowed:false,scope:null});
 return Object.freeze({allowed:true,scope:organizationId});
}
