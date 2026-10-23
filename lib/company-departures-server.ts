import 'server-only';
import {createAdminSupabase} from './admin';
import {companyContext} from './company-server';
import {operationsEnabled} from './operations-feature';
import Stripe from 'stripe';
import {monthlyPriceBinding} from './billing-currency';
export async function departureContext(org:string){
 if(!operationsEnabled())return null;
 const session=await companyContext(org);if(!session)return null;
 const admin=createAdminSupabase();
 const {data:grants,error}=await admin.from('organization_team_grants').select('team_id').eq('organization_id',org).eq('user_id',session.user.id).eq('can_offboard',true);
 if(error||!session.manager&&!grants?.length)return null;
 let members=admin.from('organization_memberships').select('user_id,display_name,role,active').eq('organization_id',org);
 if(!session.manager){const teamMembers=await admin.from('organization_team_members').select('user_id').eq('organization_id',org).in('team_id',grants!.map(g=>g.team_id));if(teamMembers.error)return null;members=members.in('user_id',[...new Set([session.user.id,...(teamMembers.data??[]).map(m=>m.user_id)])]);}
 const {data,error:memberError}=await members;if(memberError)return null;
 return {...session,members:data??[]};
}
export async function departureSnapshot(org:string,session:NonNullable<Awaited<ReturnType<typeof departureContext>>>){
 const admin=createAdminSupabase();
 let departures=admin.from('company_departures').select('id,target_id,successor_id,effective_at,time_zone,disposition,state,version,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(100);
 let seats=admin.from('company_reserved_seats').select('id,target_id,state,version,created_at').eq('organization_id',org).order('created_at',{ascending:false}).limit(100);
 if(!session.manager){const ids=session.members.map(m=>m.user_id);departures=departures.in('target_id',ids);seats=seats.in('target_id',ids);}
 const [d,r,c,j,teams,grants]=await Promise.all([departures,seats,admin.from('organization_contracts').select('seat_limit,plan_name,updated_at,valid_until').eq('organization_id',org).single(),admin.from('company_renewal_jobs').select('desired_seats,contracted_seats,target_period_end,state,last_error').eq('organization_id',org).maybeSingle(),session.manager?admin.from('organization_teams').select('id,name').eq('organization_id',org):Promise.resolve({data:[],error:null}),session.manager?admin.from('organization_team_grants').select('user_id,team_id,can_offboard').eq('organization_id',org).eq('can_offboard',true):Promise.resolve({data:[],error:null})]);
 if(d.error||r.error||c.error||j.error||teams.error||grants.error)throw Error('DEPARTURE_DATA_UNAVAILABLE');
 let billingCurrency:'mxn'|'usd'|null=null;
 const order=await admin.from('company_seat_orders').select('stripe_subscription_id').eq('organization_id',org).maybeSingle();
 if(!order.error&&!order.data)billingCurrency='mxn'; // Existing manual contracts are denominated in MXN.
 if(order.data?.stripe_subscription_id&&process.env.STRIPE_SECRET_KEY){
  try{const sub=await new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1}).subscriptions.retrieve(order.data.stripe_subscription_id);const binding=sub.items.data.length===1&&monthlyPriceBinding(sub.items.data[0].price.id);if(binding)billingCurrency=binding.currency;}catch{/* Unavailable billing never becomes an invented MXN projection. */}
 }
 return {members:session.members,departures:d.data,reservations:r.data,contract:c.data,renewal:j.data,billingCurrency,financialExecutionEnabled:process.env.GARCILOGA_SEAT_RENEWALS_ENABLED==='1',taxBasisPoints:billingCurrency==='mxn'&&process.env.GARCILOGA_MX_TAX_RATE_BPS?Number(process.env.GARCILOGA_MX_TAX_RATE_BPS):null,manager:session.manager,teams:teams.data??[],grants:grants.data??[]};
}
