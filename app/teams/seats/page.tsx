import {redirect} from 'next/navigation';
import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {getServerUser,createServerSupabase} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {getPublicPlans} from '../../../lib/public-plans-server';
import LocalizedContent from '../../components/localization/server';
import SeatPurchase from './purchase';
import "../../design-system/tokens.css";
import "../../design-system/app-components.css";
import "../[organizationId]/team-governance.css";
import Stripe from 'stripe';
import {legacyNewSeatCheckoutPaused} from '../../../lib/commercial/pricing-transition';
import {usdBillingConfigured,ENTERPRISE_BASE_MONTHLY_CENTS,type BillingCurrency} from '../../../lib/billing-currency';
export default async function SeatsPage(){
 const {data:{user}}=await getServerUser();if(!user)redirect('/login');
 const supabase=await createServerSupabase();const {data:profile}=await supabase.from('profiles').select('role,status,stripe_subscription_id').eq('id',user.id).single();if(!profile||profile.status!=='active'||profile.role==='owner')redirect('/profile');
 const {data:order,error:orderError}=await createAdminSupabase().from('company_seat_orders').select('company_name,plan_name,requested_seats,organization_id,status').eq('requester_id',user.id).eq('stripe_subscription_id',profile.stripe_subscription_id??'').maybeSingle();
 if(legacyNewSeatCheckoutPaused()&&(!profile.stripe_subscription_id||orderError||!order?.organization_id)){
  return <LocalizedContent><main className="wrap"><header className="gx-heading"><h1>Nuevos planes empresariales</h1></header><p>Estamos preparando la nueva estructura comercial. Solicita una propuesta para tu organización. Las suscripciones vigentes conservan sus condiciones.</p><Link className="btn" href="/contact">Solicitar una propuesta comercial</Link><Link className="btn secondary" href="/profile">Volver a mi cuenta</Link></main></LocalizedContent>;
 }
 const plans=await getPublicPlans();
 // Reuse the verified owner-approved live Enterprise Base SKU; never create a second subscription.
 const enterpriseAvailable=process.env.GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE==='1'&&
  process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true&&
  !profile.stripe_subscription_id;
 let billingCurrency:BillingCurrency|null=profile.stripe_subscription_id?null:'mxn';
 if(profile.stripe_subscription_id&&process.env.STRIPE_SECRET_KEY){
  try{const subscription=await new Stripe(process.env.STRIPE_SECRET_KEY,{timeout:10000,maxNetworkRetries:1}).subscriptions.retrieve(profile.stripe_subscription_id);if(subscription.currency==='usd'||subscription.currency==='mxn')billingCurrency=subscription.currency;}catch{/* No currency is assumed when the provider is unavailable. */}
 }
 if(!billingCurrency)return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-seats"><header className="gx-heading"><h1>Facturación no disponible</h1><p>No pudimos confirmar la moneda de tu suscripción. Intenta nuevamente antes de cambiar tus seats.</p></header><nav className="team-governance-nav" aria-label="Navegación"><Link href="/profile">Volver a mi cuenta</Link></nav></main></LocalizedContent>;
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-seats"><header className="gx-heading"><p className="gx-eyebrow">Licencias</p><h1>Contratar usuarios para tu organización</h1><p>El mínimo es tu usuario más cuatro seats adicionales: cinco usuarios en total. Cada persona cuenta una vez dentro de la compañía, aunque participe en varios equipos.</p><p>Al confirmarse el pago se crea una organización con tu cuenta como responsable. Debes asignar roles, organizar equipos y configurar permisos de visibilidad antes de invitar a tus empleados. Este rol administra tu compañía; no concede propiedad de Garciloga.</p></header>
 <nav className="team-governance-nav" aria-label="Navegación"><Link href="/profile">Volver a mi cuenta</Link>{order?.organization_id&&<Link href={'/teams/'+order.organization_id+'/settings'}>Configurar mi organización</Link>}</nav>
 <section className="card" aria-label="Contratación">{plans?<SeatPurchase requestId={randomUUID()} prices={[...plans.filter(p=>p.name!=='free').map(p=>({name:p.name as 'starter'|'pro',cents:p.price_monthly_cents})),
  ...(enterpriseAvailable&&billingCurrency==='mxn'?[{name:'enterprise' as const,cents:ENTERPRISE_BASE_MONTHLY_CENTS}]:[])]} existingSubscription={Boolean(profile.stripe_subscription_id)} initialCurrency={billingCurrency} usdAvailable={usdBillingConfigured()} initial={order??undefined}/>:<p role="alert">No pudimos cargar los precios. Recarga antes de contratar.</p>}
 <p className="muted">Las cuotas de ejercicios, exámenes y proyectos se mantienen por persona según el plan elegido. Los certificados y exámenes disponibles siguen incluidos dentro de esas cuotas.</p></section></main></LocalizedContent>;
}
