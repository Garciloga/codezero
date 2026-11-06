import 'server-only';
import {createAdminSupabase} from './admin';
import {createHmac} from 'node:crypto';
import {ORGANIC_CONSENT_VERSION} from './organic-leads';
import {
 verificationReady,validEmailToken,verificationNotice,eligibleToVerify,
 type VerifyIntake,
} from './organic-email-verification';

type Admin=ReturnType<typeof createAdminSupabase>;
const COLUMNS='id,channel,contact_email,created_at,detail';
/** Optional single neutral ownership challenge; never a marketing message.
 * One notification per address, not per submitted form. OFF by default. */
export async function queueEmailVerification(admin:Admin,intakeId:string,contactEmail:string){
 if(!verificationReady(process.env))return 'disabled';
 const result=await admin.from('crm_lead_intakes').select(COLUMNS).eq('id',intakeId).maybeSingle();
 if(result.error||!result.data)return 'unavailable';
 const row=result.data as VerifyIntake;
 if(!eligibleToVerify(row)||row.contact_email?.toLowerCase()!==contactEmail.toLowerCase())return 'ineligible';
 const secret=process.env.GARCILOGA_LEAD_VERIFY_SECRET!;
 let msg:{subject:string;text:string};
 try{msg=verificationNotice(row,process.env.NEXT_PUBLIC_APP_URL!,secret);}catch{return 'unavailable';}
 // The intake already has per-email and per-IP request limits. This outbox
 // dedupe fences a second verification email for the same form.
 const r=await admin.rpc('notify_email',{
  p_dedupe:'crm-verify:'+createHmac('sha256',secret).update(row.contact_email!.toLowerCase()+':'+row.created_at.slice(0,10)).digest('hex').slice(0,48),p_template:'crm.verify_marketing',
  p_category:'operations',p_user:null,p_email:contactEmail.toLowerCase(),
  p_sender:process.env.GARCILOGA_LEAD_VERIFY_FROM!,
  p_subject:msg.subject,p_body:msg.text
 });
 return r.error?'unavailable':'outbox_received';
}
/** Update the same JSONB value optimistically, so a concurrent opt-out or
 * account edit cannot be overwritten by a stale verification view. */
export async function confirmEmailVerification(admin:Admin,intakeId:string,token:string,now=new Date()){
 const result=await admin.from('crm_lead_intakes').select(COLUMNS).eq('id',intakeId).maybeSingle();
 if(result.error||!result.data)return 'not_found';
 const row=result.data as VerifyIntake;
 const secret=process.env.GARCILOGA_LEAD_VERIFY_SECRET??'';
 if(!validEmailToken(row,token,secret,now.getTime()))return 'invalid';
 const detail=row.detail!;
 const email=row.contact_email!.toLowerCase();
 const next={
  ...detail,
  marketing_email_verified_at:now.toISOString(),
  marketing_email_verified_for:email,
  marketing_email_verified_consent_version:ORGANIC_CONSENT_VERSION,
 };
 const updated=await admin.from('crm_lead_intakes')
  .update({detail:next})
  .eq('id',intakeId)
  .eq('detail',JSON.stringify(detail))
  .select('id')
  .maybeSingle();
 if(updated.error)throw Error('EMAIL_VERIFICATION_WRITE_FAILED');
 // Zero rows means the record changed (perhaps consent was revoked); fail closed.
 return updated.data?.id===intakeId?'confirmed':'conflict';
}
