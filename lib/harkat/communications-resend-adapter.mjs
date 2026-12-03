/** Future outbound worker adapter — never called from a browser route or draft creation.
 * No send is possible unless a server-side job was separately authorized,
 * a verified provider credential was configured, and an explicit env flag set.
 */
import {createHarkatResendPayload} from './communications-email.mjs';
import {legacyEnterprisePromotion} from './commercial-transition-guard.mjs';
export async function sendApprovedHarkatMessage(input,{
 env=process.env,fetchImpl=fetch
}={}){
 const key=env.HARKAT_RESEND_API_KEY||env.RESEND_API_KEY;
 if(env.HARKAT_EMAIL_SEND_MODE!=='resend'||env.HARKAT_EMAIL_SENDING_APPROVED!=='1'
  ||!key||(env.VERCEL_ENV==='production'&&!env.HARKAT_RESEND_API_KEY))throw Error('HARKAT_SENDING_DISABLED');
 if(!input||input.authorization!=='verified'||
  !/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(input.jobId||''))throw Error('HARKAT_JOB_NOT_AUTHORIZED');
 // Commercial transition: block the known retired acquisition offer before any provider call.
 if(legacyEnterprisePromotion(input).length)throw Error('HARKAT_LEGACY_COMMERCIAL_REVIEW_REQUIRED');
 const data=createHarkatResendPayload(input);
 const r=await fetchImpl('https://api.resend.com/emails',{
  method:'POST',
  headers:{
   Authorization:'Bearer '+key,
   'Content-Type':'application/json',
   'Idempotency-Key':'harkat-'+input.jobId
  },
  body:JSON.stringify(data),
  signal:AbortSignal.timeout(15000)
 });
 // Never auto-retry timeouts or 5xx without provider reconciliation: an
 // uncertain response may already mean the message was accepted.
 if(!r.ok)throw Error(r.status===429?'PROVIDER_RATE_LIMIT':'PROVIDER_SEND_UNCERTAIN');
 const result=await r.json().catch(()=>null);
 if(!result||typeof result.id!=='string'||!result.id.trim())throw Error('PROVIDER_RESPONSE_UNCERTAIN');
 return {accepted:true,providerId:result.id};
}
