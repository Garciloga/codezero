import {createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

// Server-only callers. Domain separation prevents using this MAC for another purpose.
const TTL=600;
function signature(payload:string,user:string){
  const secret=process.env.SUPABASE_SECRET_KEY;
  if(!secret||secret.length<20)throw new Error('FEEDBACK_SIGNING_UNAVAILABLE');
  return createHmac('sha256',secret).update(JSON.stringify(['nara-feedback-v1',user,payload])).digest();
}
export function issueFeedbackReceipt(source:string|null,user:string,now=Date.now()):string{
  const payload=Buffer.from(JSON.stringify({source,expires:Math.floor(now/1000)+TTL,nonce:randomBytes(16).toString('hex')})).toString('base64url');
  return payload+'.'+signature(payload,user).toString('base64url');
}
export function verifyFeedbackReceipt(token:unknown,source:string|null,user:string,now=Date.now()):string|null{
  if(typeof token!=='string'||token.length>1200)return null;
  try{
    const parts=token.split('.');
    if(parts.length!==2)return null;
    const [payload,mac]=parts;
    const expected=signature(payload,user),actual=Buffer.from(mac,'base64url');
    if(actual.length!==expected.length||!timingSafeEqual(actual,expected))return null;
    const receipt=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
    const seconds=Math.floor(now/1000);
    if(receipt.source!==source||!Number.isInteger(receipt.expires)||receipt.expires<=seconds||receipt.expires>seconds+TTL||
      typeof receipt.nonce!=='string'||!/^[a-f0-9]{32}$/.test(receipt.nonce))return null;
    return receipt.nonce;
  }catch{return null;}
}
