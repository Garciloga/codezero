/** Nara Copilot: approval for PRIVATE review only, never permission to dispatch. */
const UUID_V4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const EDITORIAL_DECISIONS=Object.freeze(['approved_hold','rejected','cancelled']);
export const EDITORIAL_STATUSES=Object.freeze(['pending_review','approved_hold','rejected','cancelled']);

export function normalizeEditorialDecision(body){
 const input=body&&typeof body==='object'&&!Array.isArray(body)?body:{};
 const issues=[];
 const id=typeof input.id==='string'?input.id.trim().toLowerCase():'';
 const idempotencyKey=typeof input.idempotencyKey==='string'?input.idempotencyKey.trim().toLowerCase():'';
 const decision=typeof input.decision==='string'?input.decision:'';
 const reason=typeof input.reason==='string'?input.reason.trim():'';
 if(!UUID_V4.test(id))issues.push('INVALID_DRAFT_ID');
 if(!UUID_V4.test(idempotencyKey))issues.push('INVALID_IDEMPOTENCY_KEY');
 if(!EDITORIAL_DECISIONS.includes(decision))issues.push('INVALID_REVIEW');
 if(reason.length>300)issues.push('INVALID_REASON');
 if(decision==='rejected'&&reason.length<5)issues.push('REASON_REQUIRED');
 if(decision==='approved_hold'&&reason.length>0)issues.push('INVALID_REASON');
 return Object.freeze({
  valid:issues.length===0,issues,canPublish:false,
  normalized:issues.length?null:Object.freeze({
   id,idempotencyKey,decision,reason:reason||null,
  }),
 });
}
export function canReviewMetaDraft(status,decision){
 if(status==='pending_review')return EDITORIAL_DECISIONS.includes(decision);
 return status==='approved_hold'&&decision==='cancelled';
}
export function safeEditorialEvent(event){
 return {
  id:event.id,draftId:event.draft_id,action:event.action,
  fromStatus:event.from_status,toStatus:event.to_status,
  reason:event.review_note||null,at:event.occurred_at,
  canPublish:false,
 };
}
