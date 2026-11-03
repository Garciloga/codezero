import {getServerUser} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {PLANS,subscriptionPrice} from '../../../lib/talent/finance/catalog';
import {liveBillingEnabled} from '../../../lib/talent/finance/live';
export const dynamic='force-dynamic';
export const metadata={title:'Planes Garciloga Talent'};
export default async function TalentPlans({searchParams}:{searchParams:Promise<{result?:string}>}){
 const {result}=await searchParams;
 const {data:{user}}=await getServerUser();
 const db=user?.email_confirmed_at?createAdminSupabase():null;
 const memberships=db&&user?await db.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).in('role',['owner','admin']):null;
 const ids=memberships?.data?.map(m=>m.organization_id)??[];
 const organizations=ids.length&&db?await db.from('organizations').select('id,name').in('id',ids).eq('active',true):null;
 const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
 return <main className="wrap"><h1>Planes Garciloga Talent</h1><p>Suscripción independiente de tu plan educativo. El impuesto aplicable y el total se muestran en Stripe antes de confirmar el pago.</p>
  {result==='pending'&&<p role="status">Estamos confirmando el pago. Podrás entrar a Talent cuando se confirme.</p>}
  {organizations?.data?.length?<form action="/api/talent/billing/checkout" method="post"><input type="hidden" name="operation" value="portal"/><label>Empresa para gestionar facturas, método de pago o cancelación<select name="organization">{organizations.data.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label><button disabled={!liveBillingEnabled()}>Gestionar suscripción existente</button></form>:null}
  {!liveBillingEnabled()&&<p role="status">La contratación está pendiente de activación. No se realizarán cobros desde esta página.</p>}
  {Object.entries(PLANS).map(([key,p])=><section key={key}><h2>{p.name}</h2><p>{p.users} usuarios · {p.vacancies} vacantes · {p.profiles} perfiles · {p.scorecards} scorecards</p>
   <p>Independiente: {money(p.standalone)}/mes. Complemento de Enterprise vigente: {money(p.enterprise)}/mes. Precios antes de impuestos.</p>
   <p>Anual independiente: {money(subscriptionPrice(key as keyof typeof PLANS,'standalone','year'))}. Anual Enterprise: {money(subscriptionPrice(key as keyof typeof PLANS,'enterprise','year'))}.</p>
   {organizations?.data?.length?<form action="/api/talent/billing/checkout" method="post"><input type="hidden" name="plan" value={key}/><fieldset disabled={!liveBillingEnabled()}><legend>Contratar {p.name}</legend>
    <label>Empresa<select name="organization" required>{organizations.data.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></label>
    <label>Modalidad<select name="channel"><option value="standalone">Talent independiente</option><option value="enterprise">Complemento Enterprise vigente</option></select></label>
    <label>Periodo<select name="interval"><option value="month">Mensual</option><option value="year">Anual, 15% de descuento</option></select></label>
    <label><input type="checkbox" name="terms" value="yes" required/>Tengo autoridad para contratar por esta empresa y acepto el importe y periodo elegidos, los <a href="/terms">Términos</a> y el <a href="/privacy">Aviso de privacidad</a>. El pago es recurrente y se renueva hasta su cancelación.</label>
    <button>Revisar total y pagar en Stripe</button></fieldset></form>:<p>{user?'Solicita acceso de propietario o administrador a tu empresa para contratar.':<a href="/login?next=%2Ftalent%2Fplanes">Inicia sesión para elegir tu empresa y contratar</a>}</p>}
  </section>)}
 </main>;
}
