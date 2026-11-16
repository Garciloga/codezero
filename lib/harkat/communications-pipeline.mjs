/** Metadata from a trusted authenticated mailbox worker, never a browser or LLM.
 * Email body/subject are deliberately unused; no email text can issue actions.
 */
const messageId=s=>typeof s==='string'&&s.length<=300&&/^<[^\s<>]+@[^\s<>]+>$/.test(s);
const mailbox='isaac.garciloga@garciloga.com';
export function parseVerifiedHarkatReply(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.source!=='zoho'
  ||value.sender_authenticated!==true||value.automatic!==false||value.mailbox!==mailbox
  ||!messageId(value.message_id)||!messageId(value.in_reply_to)
  ||typeof value.from!=='string'||value.from.length>254||!/^\S+@[^\s@]+\.[^\s@]+$/.test(value.from)
  ||typeof value.received_at!=='string'||!Number.isFinite(Date.parse(value.received_at)))return null;
 return {p_message:value.message_id,p_from:value.from.toLowerCase(),p_mailbox:mailbox,
  p_in_reply_to:value.in_reply_to,p_received:new Date(value.received_at).toISOString(),
  p_sender_authenticated:true,p_automatic:false};
}
/** Read-only provider lookup AFTER a successful send; failure must never resend.
 * Verify provider identity, sender and the sole recipient before keeping thread ID.
 */
export async function lookupHarkatOutboundMessageId({providerId,email,key},{fetchImpl=fetch}={}){
 if(typeof providerId!=='string'||!/^[a-zA-Z0-9._:-]{8,180}$/.test(providerId)||!key)return null;
 try{
  const r=await fetchImpl('https://api.resend.com/emails/'+encodeURIComponent(providerId),{
   headers:{Authorization:'Bearer '+key},signal:AbortSignal.timeout(3000)});
  if(!r.ok)return null;
  const d=await r.json();const from=typeof d.from==='string'?d.from.trim().toLowerCase():'';
  if(d.id!==providerId||!(from===mailbox||from.endsWith('<'+mailbox+'>'))
   ||!Array.isArray(d.to)||d.to.length!==1||typeof d.to[0]!=='string'
   ||d.to[0].toLowerCase()!==email.toLowerCase()||!messageId(d.message_id))return null;
  return d.message_id;
 }catch{return null;}
}
