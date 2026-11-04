import 'server-only';
import {createAdminSupabase} from './admin';
import {postSlackAssignmentNotice} from './slack-notification-server';
import {canDeliverSlackAssignment,slackRetrySeconds,slackPermanentError} from './slack-delivery-policy.mjs';
type Job={id:string;organization_id:string;assignment_id:string;category:'assignment';attempts:number;lease:string};
type Connection={organization_id:string;disconnected_at:string|null;notifications_enabled:boolean;
 notification_channel_id:string|null;notification_categories:string[];access_token_ciphertext:string|null};
export async function dispatchSlackAssignmentOutbox(){
 // No sends unless explicitly enabled after independent Slack OAuth E2E.
 if(process.env.GARCILOGA_SLACK_DISPATCH_ENABLED!=='1')return {skipped:'SLACK_DISPATCH_DISABLED',sent:0,failed:0};
 const admin=createAdminSupabase();
 const claim=await admin.rpc('slack_outbox_claim',{p_limit:4});
 if(claim.error)throw Error('SLACK_OUTBOX_UNAVAILABLE');
 let sent=0,failed=0;
 for(const job of (claim.data??[]) as Job[]){
   let ok=false,retryable=false,error='SLACK_DELIVERY_FAILED',retrySeconds=30,ts:string|null=null;
   try{
     const {data:conn,error:lookup}=await admin.from('organization_slack_connections')
      .select('organization_id,disconnected_at,notifications_enabled,notification_channel_id,notification_categories,access_token_ciphertext')
      .eq('organization_id',job.organization_id).maybeSingle();
     if(lookup)throw Error('SLACK_CONNECTION_UNAVAILABLE');
     if(!canDeliverSlackAssignment(conn as Connection|null,job))throw Error('SLACK_NOT_ALLOWED');
     // A job may outlive a revoked assignment; never notify for it.
     const {data:assignment,error:assignmentError}=await admin.from('organization_course_assignments')
      .select('id').eq('id',job.assignment_id).eq('organization_id',job.organization_id)
      .is('revoked_at',null).maybeSingle();
     if(assignmentError)throw Error('SLACK_ASSIGNMENT_UNAVAILABLE');
     if(!assignment)throw Error('SLACK_NOT_ALLOWED');
     ts=await postSlackAssignmentNotice(job.organization_id,conn!.notification_channel_id!,job.id);
     ok=true;
   }catch(e){
     error=e instanceof Error?e.message.slice(0,120):'SLACK_DELIVERY_FAILED';
     retryable=!slackPermanentError(error);
     retrySeconds=slackRetrySeconds(error,job.attempts);
   }
   const finished=await admin.rpc('slack_outbox_finish',{
     p_id:job.id,p_lease:job.lease,p_ok:ok,p_error:ok?null:error,
     p_retryable:retryable,p_retry_seconds:retrySeconds,p_message_ts:ts
   });
   if(finished.error)throw Error('SLACK_OUTBOX_FINISH_UNAVAILABLE');
   ok?sent++:failed++;
 }
 return {sent,failed};
}
