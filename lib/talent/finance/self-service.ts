import 'server-only';
import {getServerUser} from '../../supabase-server';
import {createAdminSupabase} from '../../admin';
import {liveStripe,liveTaxReady,liveBillingEnabled} from './live';
import {createSubscriptionCheckout} from './subscriptions';
import {subscriptionPrice,type Plan,type Channel} from './catalog';
import {isUuid} from '../../workspace-sandbox';
export async function customerCheckout(org:string,plan:Plan,channel:Channel,interval:'month'|'year',terms:string){
 if(!liveBillingEnabled())throw Error('TALENT_DISABLED');
 subscriptionPrice(plan,channel,interval);
 if(!isUuid(org)||terms!=='talent-billing-v1')throw Error('INVALID_COMMAND');
 const {data:{user}}=await getServerUser();if(!user?.email_confirmed_at||!user.email)throw Error('TALENT_FORBIDDEN');
 const db=createAdminSupabase(),stripe=liveStripe();
 // Fail before creating CRM/Stripe records when fiscal prerequisites are incomplete.
 await liveTaxReady(stripe);
 const enrolled=await db.rpc('talent_live_enroll_v1',{p_org:org,p_actor:user.id,p_terms:terms});
 if(enrolled.error||!enrolled.data?.clientId)throw Error('TALENT_FORBIDDEN');
 const clientId=enrolled.data.clientId as string;
 const contract=await db.from('organization_contracts').select('plan_name,active,valid_until').eq('organization_id',org).maybeSingle();
 const enterprise=contract.data?.active===true&&contract.data.plan_name==='enterprise'&&Date.parse(contract.data.valid_until)>Date.now();
 if(channel==='enterprise'&&!enterprise)throw Error('ENTERPRISE_REQUIRED');
 const mapped=await db.from('talent_finance_customers').select('stripe_customer_id').eq('organization_id',org).eq('client_id',clientId).maybeSingle();
 if(mapped.error)throw Error('CUSTOMER_LOOKUP_FAILED');
 if(!mapped.data){
  if(Date.now()-Date.parse(enrolled.data.createdAt)>23*3600000)throw Error('CUSTOMER_MANUAL_RECOVERY_REQUIRED');
  const company=await db.from('organizations').select('name').eq('id',org).single();if(company.error)throw Error('TALENT_FORBIDDEN');
  const customer=await stripe.customers.create({email:user.email,name:company.data.name,metadata:{family:'talent'}},{idempotencyKey:`talent-live:${org}:customer`});
  const saved=await db.from('talent_finance_customers').upsert({organization_id:org,client_id:clientId,stripe_customer_id:customer.id},{onConflict:'organization_id,client_id',ignoreDuplicates:true});
  if(saved.error)throw Error('CUSTOMER_BIND_FAILED');
 }
 return createSubscriptionCheckout(db,org,clientId,plan,channel,interval,enterprise);
}

export async function customerPortal(org:string){
 if(!liveBillingEnabled()||!isUuid(org))throw Error('TALENT_DISABLED');
 const {data:{user}}=await getServerUser();if(!user?.email_confirmed_at)throw Error('TALENT_FORBIDDEN');
 const db=createAdminSupabase();
 const [member,profile,company]=await Promise.all([
  db.from('organization_memberships').select('role').eq('organization_id',org).eq('user_id',user.id).eq('active',true).in('role',['owner','admin']).maybeSingle(),
  db.from('profiles').select('status').eq('id',user.id).maybeSingle(),db.from('organizations').select('active').eq('id',org).maybeSingle(),
 ]);
 if(member.error||!member.data||profile.data?.status!=='active'||company.data?.active!==true)throw Error('TALENT_FORBIDDEN');
 const account=await db.from('talent_live_accounts').select('client_id').eq('organization_id',org).maybeSingle();
 if(account.error||!account.data)throw Error('SUBSCRIPTION_NOT_FOUND');
 const mapping=await db.from('talent_finance_customers').select('stripe_customer_id').eq('organization_id',org).eq('client_id',account.data.client_id).maybeSingle();
 if(mapping.error||!mapping.data)throw Error('SUBSCRIPTION_NOT_FOUND');
 const configuration=process.env.TALENT_LIVE_PORTAL_CONFIGURATION;
 if(!configuration)throw Error('PORTAL_NOT_CONFIGURED');
 const stripe=liveStripe(),portal=await stripe.billingPortal.sessions.create({customer:mapping.data.stripe_customer_id,configuration,return_url:'https://garciloga.com/talent/planes'});
 return {url:portal.url};
}
