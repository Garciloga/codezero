import {createHmac,timingSafeEqual} from 'node:crypto';

/** Internal QA receipt contract. This is NOT a Resend/Svix webhook verifier. */
const ident=/^[A-Za-z0-9][A-Za-z0-9._:-]{7,179}$/;
const kinds=new Set(['delivered','bounced','complained']);
export function parseNotificationReceipt(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const {eventId,providerId,status}=input;
 if(typeof eventId!=='string'||!ident.test(eventId)
  ||typeof providerId!=='string'||!ident.test(providerId)
  ||typeof status!=='string'||!kinds.has(status))return null;
 return {eventId,providerId,status};
}
export function canAdvanceNotificationReceipt(current,next){
 const priority={accepted:0,delivered:1,bounced:2,complained:3};
 return Object.hasOwn(priority,current)&&Object.hasOwn(priority,next)&&priority[next]>priority[current];
}
/** HMAC over explicit UNIX second timestamp and exact raw body; constant-time verify. */
export function verifyNotificationReceiptSignature({rawBody,timestamp,signature,secret,now=Math.floor(Date.now()/1000)}){
 if(typeof rawBody!=='string'||typeof timestamp!=='string'||typeof signature!=='string'||typeof secret!=='string')return false;
 if(Buffer.byteLength(secret,'utf8')<32||Buffer.byteLength(rawBody,'utf8')>4096
  ||!/^[0-9]{10,11}$/.test(timestamp)||!/^[a-f0-9]{64}$/.test(signature))return false;
 const at=Number(timestamp);
 if(!Number.isSafeInteger(at)||Math.abs(now-at)>300)return false;
 const digest=createHmac('sha256',secret).update(timestamp+'.'+rawBody,'utf8').digest();
 const received=Buffer.from(signature,'hex');
 return received.length===digest.length&&timingSafeEqual(digest,received);
}
