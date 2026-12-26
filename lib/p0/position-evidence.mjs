/**
 * Only allow evidence for the authenticated member's assigned company position.
 * A UI projection is defense-in-depth, not a replacement for RPC and RLS checks.
 * The caller must construct scope from server-verified active membership.
 */
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ROLE=/^[a-z][a-z0-9_]{1,79}$/;

export function scopedPositionEvidence({scope,items,evidence}){
 if(!scope||!UUID.test(scope.userId??'')||!UUID.test(scope.organizationId??'')||!ROLE.test(scope.positionKey??'')||!Array.isArray(items)||!Array.isArray(evidence))throw Error('POSITION_EVIDENCE_SCOPE_UNAVAILABLE');
 const keys=new Set(items.filter(item=>item&&item.position===scope.positionKey&&typeof item.key==='string'&&item.key.length>0).map(item=>item.key));
 return evidence.filter(record=>record&&record.user_id===scope.userId&&record.organization_id===scope.organizationId&&keys.has(record.activity_key));
}
