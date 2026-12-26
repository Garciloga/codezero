import Stripe from 'stripe';
import {NextResponse} from 'next/server';
import {workspaceUser} from '../../../../../../lib/workspace-server';
import {createAdminSupabase} from '../../../../../../lib/admin';
import {boundedForm} from '../../../../../../lib/bounded-form';
import {trustedWorkspaceMutation,isUuid} from '../../../../../../lib/workspace-sandbox';

export async function POST(req:Request){
 if(!trustedWorkspaceMutation(req,process.env.NEXT_PUBLIC_APP_URL))return new Response(null,{status:403});
 const session=await workspaceUser();
 if(!session||!session.user.email_confirmed_at)return new Response(null,{status:401});
 let form:FormData;
 try{form=await boundedForm(req,1024);}catch{return new Response(null,{status:400});}
 const org=String(form.get('organization_id')??'');
 if(!isUuid(org))return new Response(null,{status:400});
 const db=createAdminSupabase();
 const {data:owner}=await db.from('free_organizations').select('id').eq('id',org)
  .eq('owner_id',session.user.id).eq('active',true).maybeSingle();
 if(!owner)return new Response(null,{status:403});
 const {data:order,error}=await db.from('company_seat_orders')
  .select('id,organization_id,stripe_subscription_id,free_upgrade_checkout_id')
  .eq('requester_id',session.user.id).eq('free_organization_id',org).maybeSingle();
 if(error||!order||order.organization_id||order.stripe_subscription_id)
  return NextResponse.redirect(new URL('/organizations/free/'+org+'?upgrade=processing',req.url),303);
 if(!order.free_upgrade_checkout_id)
  return NextResponse.redirect(new URL('/organizations/free/'+org+'?upgrade=cancelled',req.url),303);
 if(!process.env.STRIPE_SECRET_KEY)return new Response(null,{status:503});
 try{
  const stripe=new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1});
  const checkout=await stripe.checkout.sessions.retrieve(order.free_upgrade_checkout_id);
  if(checkout.status==='open')await stripe.checkout.sessions.expire(checkout.id);
  else if(checkout.status!=='expired')return NextResponse.redirect(
   new URL('/organizations/free/'+org+'?upgrade=processing',req.url),303);
  const released=await db.from('free_organizations').update({upgrade_checkout_expires_at:null})
   .eq('id',org).eq('owner_id',session.user.id).eq('active',true);
  if(released.error)throw released.error;
  return NextResponse.redirect(new URL('/organizations/free/'+org+'?upgrade=cancelled',req.url),303);
 }catch{
  return NextResponse.redirect(new URL('/organizations/free/'+org+'?upgrade=processing',req.url),303);
 }
}
