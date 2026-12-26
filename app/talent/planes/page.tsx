import LocalizedContent from '../../components/localization/server';
import {serverTranslator} from '../../../lib/localization/server';
import {translatedMetadata} from '../../../lib/localization/metadata';
import {getServerUser} from '../../../lib/supabase-server';
import {createAdminSupabase} from '../../../lib/admin';
import {PLANS,subscriptionPrice} from '../../../lib/talent/finance/catalog';
import "../../design-system/tokens.css";
import "../../design-system/app-components.css";
import {liveBillingEnabled} from '../../../lib/talent/finance/live';
import { Button, Checkbox, Select } from "../../ui";
export const dynamic='force-dynamic';
export async function generateMetadata(){return translatedMetadata({title:'Planes Garciloga Talent'});}
export default async function TalentPlans({searchParams}:{searchParams:Promise<{result?:string;plan?:string}>}){
 const {result,plan:requestedPlan}=await searchParams;
 const selectedPlan=requestedPlan&&Object.prototype.hasOwnProperty.call(PLANS,requestedPlan)?requestedPlan:null;
 const sortedPlans=Object.entries(PLANS).sort(([a],[b])=>a===selectedPlan?-1:b===selectedPlan?1:0);
 const t=await serverTranslator();
 const {data:{user}}=await getServerUser();
 const db=user?.email_confirmed_at?createAdminSupabase():null;
 const memberships=db&&user?await db.from('organization_memberships').select('organization_id').eq('user_id',user.id).eq('active',true).in('role',['owner','admin']):null;
 const ids=memberships?.data?.map(m=>m.organization_id)??[];
 const organizations=ids.length&&db?await db.from('organizations').select('id,name').in('id',ids).eq('active',true):null;
 const money=(cents:number)=>new Intl.NumberFormat('es-MX',{style:'currency',currency:'MXN'}).format(cents/100);
 return <LocalizedContent><main className="wrap gx-page gds-app"><header className="gx-heading"><p className="gx-eyebrow">GARCILOGA TALENT</p><h1>Planes Garciloga Talent</h1><p>Suscripción independiente de tu plan educativo. Selecciona tu empresa y modalidad, acepta las condiciones y pulsa «Revisar total y pagar en Stripe». Stripe mostrará los impuestos y el total antes de confirmar el pago.</p></header>
  {selectedPlan&&<p role="status">Has elegido {PLANS[selectedPlan as keyof typeof PLANS].name}. Puedes revisar y contratar este plan a continuación.</p>}
  {result==='pending'&&<p role="status">Estamos confirmando el pago. Podrás entrar a Talent cuando se confirme.</p>}
  {organizations?.data?.length?<form className="card talent-manage" action="/api/talent/billing/checkout" method="post"><input type="hidden" name="operation" value="portal"/><Select label="Empresa para gestionar facturas, método de pago o cancelación" name="organization" options={[...organizations.data.map((o) => ({ id: String(o.id), label: String(o.name) }))]} /><Button variant="secondary" type="submit" disabled={!liveBillingEnabled()}>Gestionar suscripción existente</Button></form>:null}
  {!liveBillingEnabled()&&<p role="status" className="talent-plan-note">La contratación está pendiente de activación. No se realizarán cobros desde esta página.</p>}
  <div className="talent-plan-grid">
  {sortedPlans.map(([key,p])=><section key={key} id={`checkout-${key}`} className={'card talent-plan'+(key===selectedPlan?' is-selected':'')} style={{scrollMarginTop:'6rem'}}>
   <header className="talent-plan-head"><h2>{p.name}</h2>{key===selectedPlan&&<span className="talent-plan-badge">Elegido</span>}</header>
   <p className="talent-plan-price"><strong>{money(p.standalone)}</strong><span>/mes · independiente</span></p>
   <ul className="talent-plan-specs"><li>{p.users} usuarios</li><li>{p.vacancies} vacantes</li><li>{p.profiles} perfiles</li><li>{p.scorecards} scorecards</li></ul>
   <dl className="talent-plan-prices">
    <div><dt>Complemento de Enterprise vigente</dt><dd>{money(p.enterprise)}/mes</dd></div>
    <div><dt>Anual independiente</dt><dd>{money(subscriptionPrice(key as keyof typeof PLANS,'standalone','year'))}</dd></div>
    <div><dt>Anual Enterprise</dt><dd>{money(subscriptionPrice(key as keyof typeof PLANS,'enterprise','year'))}</dd></div>
   </dl>
   <p className="talent-plan-tax">Precios antes de impuestos.</p>
   {organizations?.data?.length?<form className="talent-plan-form" action="/api/talent/billing/checkout" method="post"><input type="hidden" name="plan" value={key}/><fieldset disabled={!liveBillingEnabled()}><legend>Contratar {p.name}</legend>
    <Select label="Empresa" name="organization" mark="required" options={[...organizations.data.map((o) => ({ id: String(o.id), label: String(o.name) }))]} />
    <Select label="Modalidad" name="channel" options={[{ id: "standalone", label: t("Talent independiente") }, { id: "enterprise", label: t("Complemento Enterprise vigente") }]} />
    <Select label="Periodo" name="interval" options={[{ id: "month", label: t("Mensual") }, { id: "year", label: t("Anual, 15% de descuento") }]} />
    <Checkbox className="talent-plan-terms" name="terms" value="yes" isRequired><span>Tengo autoridad para contratar por esta empresa y acepto el importe y periodo elegidos, los <a href="/terms">Términos</a> y el <a href="/privacy">Aviso de privacidad</a>. El pago es recurrente y se renueva hasta su cancelación.</span></Checkbox>
    <Button type="submit">Revisar total y pagar en Stripe</Button></fieldset></form>:<p>{user?<>Para contratar debes ser propietario o administrador de una empresa activa en Garciloga. <a href="/contact">Solicita el alta o acceso empresarial</a> si aún no aparece tu empresa.</>:<a href={`/login?next=${encodeURIComponent('/talent/planes?plan='+key+'#checkout-'+key)}`}>Inicia sesión para contratar {p.name} y continuar a Stripe</a>}</p>}
  </section>)}
  </div>
 </main></LocalizedContent>;
}
