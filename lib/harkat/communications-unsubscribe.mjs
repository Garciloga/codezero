import {createHmac,timingSafeEqual} from 'node:crypto';

/** Marketing opt-out links carry no email or account ID in clear text.
 * Secret must be kept on the server and stable for the lifetime of sent emails.
 */
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i;
const tokenPattern=/^[a-f0-9]{64}$/;
const readSecret=(env)=>{
 const secret=env.HARKAT_UNSUBSCRIBE_SECRET;
 if(typeof secret!=='string'||secret.length<32)throw Error('UNSUBSCRIBE_NOT_CONFIGURED');
 return secret;
};
export function signHarkatUnsubscribe(recipientId,env=process.env){
 if(typeof recipientId!=='string'||!uuid.test(recipientId))throw Error('INVALID_RECIPIENT');
 return createHmac('sha256',readSecret(env))
  .update('harkat:marketing-opt-out:v1:'+recipientId.toLowerCase()).digest('hex');
}
export function verifyHarkatUnsubscribe(recipientId,token,env=process.env){
 if(typeof recipientId!=='string'||!uuid.test(recipientId)||
  typeof token!=='string'||!tokenPattern.test(token))return false;
 const expected=Buffer.from(signHarkatUnsubscribe(recipientId,env),'hex');
 const provided=Buffer.from(token,'hex');
 return timingSafeEqual(expected,provided);
}
export function harkatUnsubscribeUrl(recipientId,origin,env=process.env){
 const u=new URL('/comunicaciones/baja',origin);
 if(u.protocol!=='https:')throw Error('HTTPS_REQUIRED');
 u.searchParams.set('rid',recipientId);
 u.searchParams.set('token',signHarkatUnsubscribe(recipientId,env));
 return u.toString();
}
