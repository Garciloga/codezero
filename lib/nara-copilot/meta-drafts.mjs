import {assessDirectDraft} from './direct-publishing.mjs';
/**
 * Nara Copilot QA: normalize a potential durable Meta draft.
 * This module has no storage, API, OAuth or publishing side effects.
 */
const UUID_V4=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export const META_DRAFT_STATES=Object.freeze(['pending_review','cancelled']);

export function normalizeMetaDraft(body,now=Date.now()){
 const input=body&&typeof body==='object'&&!Array.isArray(body)?body:{};
 const preflight=assessDirectDraft(input,now);
 const issues=[...preflight.issues];
 const network=input.network;
 if(network!=='facebook'&&network!=='instagram'){
  if(!issues.includes('INVALID_NETWORK'))issues.push('INVALID_NETWORK');
 }
 const idempotencyKey=typeof input.idempotencyKey==='string'?input.idempotencyKey.trim().toLowerCase():'';
 if(!UUID_V4.test(idempotencyKey))issues.push('INVALID_IDEMPOTENCY_KEY');
 const caption=typeof input.caption==='string'?input.caption.trim():'';
 const media=typeof input.mediaUrl==='string'?input.mediaUrl.trim():'';
 const planned=typeof input.scheduledAt==='string'?input.scheduledAt.trim():'';
 const parsed=Date.parse(planned);
 return Object.freeze({
  valid:issues.length===0,issues,
  normalized:issues.length===0?Object.freeze({
   network,caption,mediaUrl:media||null,
   scheduledAt:new Date(parsed).toISOString(),idempotencyKey
  }):null,
  canPublish:false,
 });
}

/** Fail closed: only Meta owner-approved assets saved for manual review. */
export function assessMetaDraftConnection(connection,network,now=Date.now()){
 if(!connection||connection.status!=='pending_publish_review')return 'META_SELECTION_REQUIRED';
 if(!Array.isArray(connection.selected_networks)||!connection.selected_networks.includes(network))return 'NETWORK_NOT_SELECTED';
 if(typeof connection.selected_page_id!=='string'||!/^\d{4,30}$/.test(connection.selected_page_id))
  return 'PAGE_NOT_SELECTED';
 if(network==='instagram'&&(typeof connection.selected_ig_id!=='string'||!/^\d{4,30}$/.test(connection.selected_ig_id)))
  return 'INSTAGRAM_NOT_LINKED';
 if(!connection.permissions_verified_at||!Number.isFinite(Date.parse(connection.permissions_verified_at)))return 'PERMISSIONS_UNVERIFIED';
 if(!connection.token_expires_at||!Number.isFinite(Date.parse(connection.token_expires_at))||
   Date.parse(connection.token_expires_at)<=now+5*60*1000)return 'OAUTH_REAUTH_REQUIRED';
 return null;
}

/** Explicitly never expose authentication payloads in draft API responses. */
export function safeMetaDraft(row){
 return {
  id:row.id,network:row.network,caption:row.caption,mediaUrl:row.media_url||'',
  scheduledAt:row.scheduled_at,status:row.status,
  pageName:row.selected_page_name||'Garciloga',
  createdAt:row.created_at,updatedAt:row.updated_at,
  canPublish:false,published:false,
 };
}
