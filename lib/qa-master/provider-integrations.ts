import 'server-only';
import Stripe from 'stripe';
import {createHmac,randomUUID,timingSafeEqual} from 'node:crypto';
import {createAdminSupabase} from '../admin';
import {dispatchNotificationEmailBatch} from '../notification-email-server';

const BRANCH='feat/nara-qa-master-modular-certification-20261031';
const HOST='codezero-git-feat-nara-qa-master-modular-cert-bdf62b-codezerov1.vercel.app';
type State={runId:string;owner:string;learner:string;customer:string;clock:string;createdAt:number;proof:string};
function demand(ok:unknown,code:string):asserts ok{if(!ok)throw Error(code);}
const unsigned=(s:State)=>JSON.stringify({runId:s.runId,owner:s.owner,learner:s.learner,customer:s.customer,clock:s.clock,createdAt:s.createdAt});
const proof=(s:State)=>createHmac('sha256',process.env.GARCILOGA_QA_FIXTURE_AGENT_KEY!).update(unsigned(s)).digest('hex');
const equal=(a:string,b:string)=>/^[a-f0-9]{64}$/.test(a)&&a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));

export function providerContextAllowed(env:NodeJS.ProcessEnv=process.env){
 return env.VERCEL_ENV==='preview'&&env.VERCEL_GIT_COMMIT_REF===BRANCH&&env.CODEZERO_ENVIRONMENT==='sandbox'&&
  env.CODEZERO_SANDBOX_PROJECT_REF==='lfbviwinvgcydgcpfezp'&&env.NEXT_PUBLIC_SUPABASE_URL==='https://lfbviwinvgcydgcpfezp.supabase.co'&&
  env.GARCILOGA_QA_MASTER_ATTEST==='1'&&env.CODEZERO_QA_PROVIDER_TESTS==='1'&&env.STRIPE_SECRET_KEY?.startsWith('sk_test_')&&
  (env.GARCILOGA_QA_FIXTURE_AGENT_KEY?.length??0)>=48;
}
export function verifyProviderRequest(body:unknown,timestamp:string,signature:string,now=Date.now()){
 const secret=process.env.SUPABASE_SECRET_KEY;
 if(!secret||!/^\d{10,11}$/.test(timestamp)||Math.abs(now/1000-Number(timestamp))>300)return false;
 return equal(signature,createHmac('sha256',secret).update(timestamp+'.'+JSON.stringify(body)).digest('hex'));
}

export async function providerOperation(body:any,req:Request){
 demand(providerContextAllowed(),'QA_PROVIDER_CONTEXT_REQUIRED');
 const origin=new URL(req.url).origin;demand(new URL(origin).hostname===HOST,'QA_PROVIDER_HOST_REQUIRED');
 demand(body&&['prepare','verify','email','cleanup'].includes(body.action),'INVALID_QA_PROVIDER_ACTION');
 demand(/^\d{8}-[0-9a-f]{10}$/.test(body.runId),'INVALID_QA_RUN');
 demand([body.owner,body.learner].every(id=>typeof id==='string'&&/^[a-f0-9-]{36}$/.test(id))&&body.owner!==body.learner,'INVALID_QA_ACTORS');
 const admin=createAdminSupabase(),stripe=new Stripe(process.env.STRIPE_SECRET_KEY!);
 for(const role of ['owner','learner'] as const){
  const identity=await admin.auth.admin.getUserById(body[role]);
  demand(!identity.error&&identity.data.user?.email==='nara-qa-'+body.runId+'-'+role+'@example.invalid','FRESH_QA_IDENTITY_REQUIRED');
  demand(Date.now()-Date.parse(identity.data.user!.created_at)<7200000,'FRESH_QA_IDENTITY_REQUIRED');
 }
 const checkDB=async(query:PromiseLike<any>,code:string)=>{const result=await query;demand(!result.error,code);return result.data;};
 const profile=()=>checkDB(admin.from('profiles').select('plan_name,billing_status,stripe_customer_id,stripe_subscription_id').eq('id',body.learner).single(),'QA_PROFILE_READ_FAILED');
 const sameOriginHeaders:Record<string,string>={Origin:origin};
 for(const key of ['cookie','x-vercel-trusted-oidc-idp-token']){const value=req.headers.get(key);if(value)sameOriginHeaders[key]=value;}
 const post=async(path:string,data:string,headers:Record<string,string>,status=200)=>{
  demand(['/api/stripe/webhook','/api/internal/notification-email/receipt'].includes(path),'QA_CALLBACK_PATH_REQUIRED');
  const response=await fetch(origin+path,{method:'POST',headers:{...sameOriginHeaders,...headers},body:data,redirect:'error',signal:AbortSignal.timeout(20000)});
  demand(response.status===status,'QA_CALLBACK_HTTP_'+response.status);return response;
 };
 if(body.action==='prepare'){
  const current=await profile();demand(!current.stripe_customer_id&&!current.stripe_subscription_id,'QA_EMPTY_BILLING_FIXTURE_REQUIRED');
  const clock=await stripe.testHelpers.testClocks.create({frozen_time:Math.floor(Date.now()/1000),name:'Nara QA '+body.runId},{idempotencyKey:'nara-clock-'+body.runId});
  try{
  const customer=await stripe.customers.create({test_clock:clock.id,name:'Nara QA disposable customer',metadata:{nara_run_id:body.runId,user_id:body.learner}},{idempotencyKey:'nara-customer-'+body.runId});
  demand(!customer.livemode,'STRIPE_LIVE_OBJECT_REJECTED');
  await checkDB(admin.from('profiles').update({stripe_customer_id:customer.id}).eq('id',body.learner),'QA_CUSTOMER_BINDING_FAILED');
  const state:State={runId:body.runId,owner:body.owner,learner:body.learner,customer:customer.id,clock:clock.id,createdAt:Date.now(),proof:''};state.proof=proof(state);
  return {ok:true,state};
  }catch(error){await stripe.testHelpers.testClocks.del(clock.id);await checkDB(admin.from('profiles').update({stripe_customer_id:null}).eq('id',body.learner),'QA_CUSTOMER_ROLLBACK_FAILED');throw error;}
 }
 const state=body.state as State;
 demand(state&&state.runId===body.runId&&state.owner===body.owner&&state.learner===body.learner&&equal(state.proof,proof(state))&&Date.now()-state.createdAt<86400000,'QA_PROVIDER_PROOF_REQUIRED');
 const customer=await stripe.customers.retrieve(state.customer);
 demand(!('deleted' in customer)&&customer.metadata.nara_run_id===state.runId&&customer.metadata.user_id===state.learner&&!customer.livemode,'QA_PROVIDER_OWNERSHIP_REQUIRED');
 const events:string[]=[];
 const webhook=async(event:Stripe.Event,invalid=false)=>{
  demand(!event.livemode,'STRIPE_LIVE_EVENT_REJECTED');
  const raw=JSON.stringify(event),signature=stripe.webhooks.generateTestHeaderString({payload:raw,secret:process.env.STRIPE_WEBHOOK_SECRET!});
  const response=await post('/api/stripe/webhook',raw,{'content-type':'application/json','stripe-signature':invalid?'invalid':signature},invalid?400:200);
  if(!invalid)events.push(event.id);return response;
 };
 const findEvent=async(type:string,id:string)=>{
  for(let attempt=0;attempt<12;attempt++){
   const list=await stripe.events.list({type,limit:100});const found=list.data.find(e=>(e.data.object as any).id===id);
   if(found)return found;await new Promise(resolve=>setTimeout(resolve,1000));
  }
  throw Error('REAL_STRIPE_EVENT_NOT_FOUND');
 };
 if(body.action==='cleanup'){
  // The server-signed state authorizes only the clock/customer it created for this fresh QA identity.
  const types=['checkout.session.completed','invoice.paid','customer.subscription.created','customer.subscription.updated','customer.subscription.deleted'];
  for(const type of types){const list=await stripe.events.list({type,limit:100});for(const e of list.data){const o=e.data.object as any;if(o.customer===state.customer&&!e.livemode)events.push(e.id);}}
  await stripe.testHelpers.testClocks.del(state.clock);
  let deleted=false;
  try{const removed=await stripe.customers.retrieve(state.customer);deleted='deleted' in removed&&removed.deleted===true;}catch(error){if((error as any)?.statusCode===404)deleted=true;else throw error;}
  demand(deleted,'QA_STRIPE_CUSTOMER_REMAINS');
  const cancellations=await admin.from('account_cancellation_history').delete().eq('user_id',state.learner);
  demand(!cancellations.error||['42P01','PGRST205'].includes(cancellations.error.code),'QA_CANCELLATION_CLEANUP_FAILED');
  if(events.length)await checkDB(admin.from('stripe_webhook_events').delete().in('event_id',[...new Set(events)]),'QA_STRIPE_EVENT_CLEANUP_FAILED');
  await checkDB(admin.from('profiles').update({plan_name:'starter',billing_status:null,stripe_customer_id:null,stripe_subscription_id:null}).eq('id',state.learner),'QA_BILLING_RESTORE_FAILED');
  return {ok:true,cleanup:'PASS'};
 }
 if(body.action==='verify'){
 demand(typeof body.checkoutSession==='string'&&/^cs_test_[A-Za-z0-9]+$/.test(body.checkoutSession),'TEST_CHECKOUT_REQUIRED');
 const session=await stripe.checkout.sessions.retrieve(body.checkoutSession);
 demand(!session.livemode&&session.customer===state.customer&&session.metadata?.user_id===state.learner&&session.status==='complete'&&session.payment_status==='paid','REAL_CHECKOUT_PAYMENT_REQUIRED');
 const checkoutEvent=await findEvent('checkout.session.completed',session.id);
 await webhook(checkoutEvent,true);await webhook(checkoutEvent);
 const duplicate=await (await webhook(checkoutEvent)).json();demand(duplicate.duplicate===true,'STRIPE_REPLAY_NOT_IDEMPOTENT');
 let saved=await profile();demand(saved.plan_name==='starter'&&saved.billing_status==='active'&&saved.stripe_customer_id===state.customer&&saved.stripe_subscription_id===session.subscription,'PAID_CHECKOUT_NOT_ACTIVATED');
 const subscription=await stripe.subscriptions.retrieve(String(session.subscription));demand(!subscription.livemode&&subscription.status==='active','TEST_SUBSCRIPTION_NOT_ACTIVE');
 const period=(subscription as any).current_period_end??subscription.items.data[0].current_period_end;
 await stripe.testHelpers.testClocks.advance(state.clock,{frozen_time:period+3*86400+3600});
 let ready=false;for(let i=0;i<45;i++){const clock=await stripe.testHelpers.testClocks.retrieve(state.clock);if(clock.status==='ready'){ready=true;break;}await new Promise(resolve=>setTimeout(resolve,1000));}
 demand(ready,'TEST_CLOCK_NOT_READY');
 const invoices=await stripe.invoices.list({customer:state.customer,limit:10});
 const renewal=invoices.data.find(i=>i.billing_reason==='subscription_cycle'&&i.status==='paid'&&i.amount_paid>0&&!i.livemode);demand(renewal,'RENEWAL_PAYMENT_NOT_FOUND');
 await webhook(await findEvent('invoice.paid',renewal!.id));saved=await profile();demand(saved.billing_status==='active'&&saved.stripe_subscription_id===subscription.id,'RENEWAL_NOT_PERSISTED');
 return {ok:true,stripe:{checkout:'PASS',activation:'PASS',renewal:'PASS',signatureRejection:'PASS',idempotency:'PASS',webhookTransport:'signed-replay-of-real-provider-events'}};
 }
 const emailResults:any[]=[];
 try{
  for(const status of ['delivered','bounced','complained']){
   await checkDB(admin.from('notification_email_suppressions').delete().eq('user_id',state.learner),'QA_EMAIL_RESET_FAILED');
   const pending=await admin.from('notification_email_outbox').select('id',{count:'exact',head:true}).in('status',['pending','sending']);
   demand(!pending.error&&pending.count===0,'QA_EMAIL_QUEUE_NOT_ISOLATED');
   const identity=await admin.auth.admin.updateUserById(state.learner,{email:status+'@resend.dev',email_confirm:true});demand(!identity.error,'QA_SINK_IDENTITY_FAILED');
   await checkDB(admin.from('notification_email_preferences').upsert({user_id:state.learner,opted_in:true,enabled_types:['assignment'],locale:'es'},{onConflict:'user_id'}),'QA_EMAIL_CONSENT_FAILED');
   const id=randomUUID();await checkDB(admin.from('notification_email_outbox').insert({id,user_id:state.learner,event_key:'nara-qa:'+state.runId+':'+status,category:'assignment'}),'QA_EMAIL_ENQUEUE_FAILED');
   const sent=await dispatchNotificationEmailBatch();demand(sent.claimed===1&&sent.accepted===1&&sent.simulated===0,'QA_EMAIL_PROVIDER_NOT_ACCEPTED');
   const job=await checkDB(admin.from('notification_email_outbox').select('provider_id,status').eq('id',id).eq('user_id',state.learner).single(),'QA_EMAIL_READ_FAILED');demand(job.provider_id&&job.status==='accepted','QA_EMAIL_ACCEPTANCE_NOT_PERSISTED');
   const receiptBody=JSON.stringify({eventId:'nara-qa-'+state.runId+'-'+status,providerId:job.provider_id,status}),timestamp=String(Math.floor(Date.now()/1000));
   const signature=createHmac('sha256',process.env.CODEZERO_NOTIFICATION_RECEIPT_SECRET!).update(timestamp+'.'+receiptBody).digest('hex');
   const receiptHeaders={'content-type':'application/json','x-garciloga-receipt-timestamp':timestamp,'x-garciloga-receipt-signature':signature};
   await post('/api/internal/notification-email/receipt',receiptBody,{...receiptHeaders,'x-garciloga-receipt-signature':'0'.repeat(64)},401);
   const recorded=await (await post('/api/internal/notification-email/receipt',receiptBody,receiptHeaders,202)).json();demand(recorded.recorded===true,'QA_EMAIL_RECEIPT_NOT_PERSISTED');
   await post('/api/internal/notification-email/receipt',receiptBody,receiptHeaders,202);
   const tracked=await checkDB(admin.from('notification_email_outbox').select('status').eq('id',id).single(),'QA_EMAIL_RECEIPT_READ_FAILED');demand(tracked.status===status,'QA_EMAIL_FINAL_STATUS_MISMATCH');
   emailResults.push({expected:status,providerId:job.provider_id,applicationReceipt:'PASS',receiptTransport:'signed-internal-QA-replay'});
  }
 }finally{
  const restored=await admin.auth.admin.updateUserById(state.learner,{email:'nara-qa-'+state.runId+'-learner@example.invalid',email_confirm:true});demand(!restored.error,'QA_EMAIL_IDENTITY_RESTORE_FAILED');
  await checkDB(admin.from('notification_email_outbox').delete().eq('user_id',state.learner).like('event_key','nara-qa:'+state.runId+':%'),'QA_EMAIL_CLEANUP_FAILED');
  await checkDB(admin.from('notification_email_preferences').delete().eq('user_id',state.learner),'QA_EMAIL_PREF_CLEANUP_FAILED');
  await checkDB(admin.from('notification_email_suppressions').delete().eq('user_id',state.learner),'QA_EMAIL_SUPPRESSION_CLEANUP_FAILED');
 }
 return {ok:true,email:emailResults};
}
