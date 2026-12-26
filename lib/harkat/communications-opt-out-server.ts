import 'server-only';
import {createAdminSupabase} from '../admin';
import {verifyHarkatUnsubscribe} from './communications-unsubscribe.mjs';

/** Public subscription opt-out is token-authorized, not account-authorized.
 * Never reveal whether a mailbox exists in Harkat or which company owns it.
 * The signed recipient record is immutable even if a campaign is paused.
 */
export async function optOutHarkatMarketingRecipient(recipientId:string,token:string):
 Promise<'done'|'invalid'|'unavailable'>{
 let verified=false;
 try{verified=verifyHarkatUnsubscribe(recipientId,token);}
 catch{return 'unavailable';}
 if(!verified)return 'invalid';
 const admin=createAdminSupabase();
 const {data,error}=await admin.from('harkat_communication_recipients')
  .select('email,harkat_communication_campaigns!inner(category)')
  .eq('id',recipientId).maybeSingle();
 const c=data?.harkat_communication_campaigns as {category:string}|{category:string}[]|null|undefined;
 const category=Array.isArray(c)?c[0]?.category:c?.category;
 if(error)return 'unavailable';
 if(!data||!['marketing','product_update'].includes(category??''))return 'invalid';
 const updated=await admin.from('harkat_communication_preferences').upsert({
  email:data.email,
  marketing_opt_out_at:new Date().toISOString(),
  updated_at:new Date().toISOString()
 },{onConflict:'email'});
 return updated.error?'unavailable':'done';
}
