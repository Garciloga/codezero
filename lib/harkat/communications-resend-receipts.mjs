/** Parse ONLY a verified Resend webhook body. Signature verification belongs
 * to the existing /api/webhooks/resend entrypoint, before this parser is called.
 * Never attribute a message to Harkat from its subject alone.
 */
const events=new Set([
 'email.sent','email.delivered','email.delivery_delayed',
 'email.bounced','email.complained','email.suppressed','email.failed'
]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const email=/^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
const providerId=/^[a-zA-Z0-9._:-]{8,180}$/;
const svixId=/^[a-zA-Z0-9_.-]{3,120}$/;
const sender='isaac.garciloga@garciloga.com';
export function parseHarkatResendReceipt(svixMessageId,rawBody){
 if(typeof rawBody!=='string'||rawBody.length>65536||!svixId.test(svixMessageId??''))return null;
 let event;
 try{event=JSON.parse(rawBody);}catch{return null;}
 if(!event||!events.has(event.type))return null;
 const d=event.data;
 if(!d||!providerId.test(d.email_id??'')||typeof d.from!=='string')return null;
 const actualFrom=d.from.trim().toLowerCase();
 if(actualFrom!==sender&&!actualFrom.endsWith('<'+sender+'>'))return null;
 // Resend's per-recipient event model should include exactly one recipient.
 if(!Array.isArray(d.to)||d.to.length!==1||typeof d.to[0]!=='string')return null;
 const recipient=d.to[0].trim().toLowerCase();
 if(!email.test(recipient)||recipient.length>254)return null;
 const created=typeof event.created_at==='string'?Date.parse(event.created_at):NaN;
 if(!Number.isFinite(created))return null;
 const tag=d.tags&&typeof d.tags==='object'&&!Array.isArray(d.tags)?d.tags.harkat_job:null;
 const jobId=typeof tag==='string'&&uuid.test(tag)?tag.toLowerCase():null;
 const testTag=d.tags&&typeof d.tags==='object'&&!Array.isArray(d.tags)?d.tags.harkat_test:null;
 const testId=typeof testTag==='string'&&uuid.test(testTag)?testTag.toLowerCase():null;
 const bounceType=typeof d.bounce?.type==='string'?d.bounce.type.toLowerCase():'';
 const permanentBounce=event.type==='email.bounced'&&bounceType==='permanent';
 return {
  eventId:svixMessageId,
  providerId:d.email_id,
  type:event.type,
  occurredAt:new Date(created).toISOString(),
  email:recipient,
  jobId,
  ...(testId?{testId}:{}),
  permanentBounce
 };
}
