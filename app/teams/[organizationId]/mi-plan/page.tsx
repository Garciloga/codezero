import Link from 'next/link';
import {notFound} from 'next/navigation';
import LocalizedContent from '../../../components/localization/server';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {enterpriseModularPreviewEnabled,enterpriseModularQuoteViewerEnabled} from '../../../../lib/enterprise-modular-preview-server';
import {serverReadiness,commercialEnabled} from '../../../../lib/commercial-billing-server';
import {COMMERCIAL_MATRIX_ROWS,PLAN_ORDER,PLAN_CELL_LABELS,catalogPlanCell,matrixAudit,verifyCompanyPlan} from '../../../../lib/plan-capability-matrix.ts';
import {type CatalogItem,type BaseKey} from '../../../../lib/commercial-catalog.ts';
import styles from './mi-plan.module.css';
import EnterpriseCheckoutPicker from './enterprise-checkout-picker';
import {createAdminSupabase} from '../../../../lib/admin';
import {enterpriseLiveCheckoutGate} from '../../../../lib/enterprise-live-checkout-policy.ts';
import {ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE,enterpriseLiveCatalogQuotes} from '../../../../lib/enterprise-modular-live-stripe-preflight.ts';
import {assertEnterpriseLiveSkuCertified} from '../../../../lib/enterprise-live-sku-certification-policy.ts';

export const dynamic='force-dynamic';
export const metadata={title:'Mi plan y mis módulos · Garciloga',robots:{index:false,follow:false}};
const labels:Readonly<Record<BaseKey,string>>={free:'Free',starter:'Starter',pro:'Pro',enterprise:'Enterprise'};

/** Server-only display gate. Checkout independently revalidates the full certificate and live Price. */
async function certifiedEnterpriseOffers(){
 if(!enterpriseLiveCheckoutGate())return [];
 const candidates=[
  {priceId:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.priceId,
   name:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.name,
   interval:'month' as const,unitAmountCents:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.unitSeatCents,
   lookupKey:ENTERPRISE_MODULAR_LIVE_MONTHLY_BASE.lookupKey},
  ...enterpriseLiveCatalogQuotes().filter(x=>x.base==='enterprise').map(x=>({
   priceId:x.priceId,name:x.name,interval:'year' as const,
   unitAmountCents:x.annualSeatCents,lookupKey:x.lookupKey
  }))
 ];
 const {data,error}=await createAdminSupabase().from('enterprise_live_sku_certifications')
  .select('sku_key,stripe_price_id,entitlement_keys,certified,certification_version,certified_by,certified_at')
  .eq('certified',true).in('sku_key',candidates.map(x=>x.lookupKey));
 if(error||!data)return [];
 return candidates.filter(candidate=>{
  const row=data.find(item=>item.sku_key===candidate.lookupKey);
  try{
   assertEnterpriseLiveSkuCertified(row??null,{
    skuKey:candidate.lookupKey,priceId:candidate.priceId
   });
   return true;
  }catch{return false;}
 }).map(({priceId,name,interval,unitAmountCents})=>({priceId,name,interval,unitAmountCents}));
}


/**
 * Commercial discovery, not entitlement enforcement or authorization.
 * Contract status is read from the signed-in owner's RLS-scoped session.
 */
export default async function CompanyPlan({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 const ctx=await companyContext(org);
 if(!ctx||!ctx.manager)notFound();
 const internal=await isPlatformInternalOrganization(org);
 const offers=internal?[]:await certifiedEnterpriseOffers();
 const contract=internal?null:await ctx.supabase.from('organization_contracts')
  .select('plan_name,active,valid_until,seat_limit')
  .eq('organization_id',org).maybeSingle();
 const verified=verifyCompanyPlan(contract?.data??null,!internal&&Boolean(contract)&&!contract?.error);
 const plan=internal?'Enterprise interno':
  verified.status==='active'&&verified.plan?labels[verified.plan]:
  verified.status==='expired'?'Contrato sin vigencia confirmada':'Plan por verificar';
 const ready=serverReadiness(),billingEnabled=commercialEnabled();
 const audit=matrixAudit();
 const core=COMMERCIAL_MATRIX_ROWS.filter(i=>i.product==='company'||i.product==='learning');
 const external=COMMERCIAL_MATRIX_ROWS.filter(i=>i.product==='talent'||i.product==='opportunities');
 const state=(it:CatalogItem,base:BaseKey)=>PLAN_CELL_LABELS[catalogPlanCell(it,base,ready,billingEnabled)];
 return <LocalizedContent><main className="wrap" style={{paddingBlock:32}}>
  <nav aria-label="Ruta de mi plan" className={styles.breadcrumbs}>
   <Link href={'/teams/'+org}>Mi empresa</Link><span aria-hidden="true">/</span>
   <Link href={'/teams/'+org+'/modules'}>Módulos</Link><span aria-hidden="true">/</span>
   <strong>Mi plan</strong>
  </nav>
  <header className="editorial-hero">
   <span className="pill">Garciloga 360° · Matriz comercial</span>
   <h1>Mi plan y mis módulos</h1>
   <p>Compara las declaraciones del catálogo por plan y consulta los productos complementarios, sin perder tus condiciones contratadas.</p>
  </header>
  <section className={styles.summary} aria-label="Resumen de contrato">
   <article className="card">
    <p className="muted">Organización</p>
    <h2>{ctx.company.name}</h2>
    <p>El acceso operativo sigue sujeto al rol y al derecho confirmado de cada persona.</p>
   </article>
   <article className="card">
    <p className="muted">Plan identificado</p>
    <h2>{plan}</h2>
    <p>{internal?'Exención interna de Garciloga: sin compras de módulos ni cargos.':
     verified.status==='active'? 'Contrato activo según registro empresarial accesible para tu cuenta.':
     'No se ha podido verificar el contrato vigente desde esta sesión; no significa que hayas perdido acceso.'}</p>
   </article>
   <article className="card">
    <p className="muted">Capacidades documentadas</p>
    <h2>{audit.capabilities}</h2>
    <p>{audit.exactLinks} vinculadas a un producto comercial de forma estricta; {audit.pendingReconciliation} pendientes de conciliación y {audit.planned} planificadas.</p>
   </article>
  </section>
  {offers.length>0&&<EnterpriseCheckoutPicker organizationId={org} offers={offers}/>}
  <section className="card">
   <h2>¿Qué incluye cada plan?</h2>
   <p>Las comparaciones proceden del catálogo comercial existente, no de promesas nuevas de funciones. Una inclusión declarada lleva asterisco porque depende de habilitación, vigencia, contenido y permisos. «Sin inclusión registrada» no equivale a una exclusión de tu contrato histórico.</p>
   <div className={styles.scroller} role="region" tabIndex={0} aria-label="Comparativa de planes, desplazable horizontalmente">
    <table className={styles.matrix}>
     <caption>Declaraciones comerciales por producto y plan</caption>
     <thead><tr><th scope="col">Producto o módulo</th>{PLAN_ORDER.map(p=><th scope="col" key={p}>{labels[p]}</th>)}</tr></thead>
     <tbody>
      {core.map(it=><tr key={it.key}>
       <th scope="row"><strong>{it.name}</strong><small>{it.product==='company'?'Empresa':'Formación'} · {it.billing==='contract'?'Por contrato':it.billing==='one_time'?'Servicio único':'Módulo recurrente'}</small></th>
       {PLAN_ORDER.map(p=><td key={p}>{state(it,p)}</td>)}
      </tr>)}
     </tbody>
    </table>
   </div>
   <p className="muted">Los precios, descuentos, asientos y prorrateos se determinan en los flujos vigentes de contratación y no en esta matriz informativa.</p>
  </section>
  <section className="card">
   <h2>Servicios con contratación independiente</h2>
   <p>Talent y Oportunidades tienen flujos propios. Su presencia no los incorpora a Free, Starter, Pro ni Enterprise.</p>
   <div className={styles.external}>
    {external.map(it=><article className={styles.externalItem} key={it.key}>
     <strong>{it.name}</strong>
     <small>{it.product==='talent'?'Garciloga Talent':'Oportunidades'} · {it.billing==='one_time'?'Por servicio':'Suscripción independiente'}</small>
    </article>)}
   </div>
  </section>
  <section className="card">
   <h2>Funcionalidades de mi organización</h2>
   <p>La relación entre las 45 funciones y cada plan todavía necesita conciliación con los contratos y licencias heredados. No marcaré como contratada, bloqueada o vendible una función cuya fuente no esté comprobada.</p>
   <div className={styles.actions}>
    {enterpriseModularQuoteViewerEnabled()&&<Link className="btn" href={'/teams/'+org+'/cotizador-modular'}>Simular planes y bundles anuales</Link>}
    {enterpriseModularPreviewEnabled()&&!internal&&<Link className="btn secondary" href={'/teams/'+org+'/ampliaciones-licencias'}>Ampliaciones de licencias</Link>}
    <Link className="btn" href={'/teams/'+org+'/capabilities'}>Explorar capacidades por suite</Link>
    <Link className="btn secondary" href={'/teams/'+org+'/modules'}>Revisar mis licencias</Link>
    {!internal&&<Link className="btn secondary" href={'/teams/'+org+'/enterprise-licenses'}>Administrar licencias Enterprise Modular</Link>}
    {!internal&&<Link className="btn secondary" href={'/teams/'+org+'/ampliar'}>Consultar ampliaciones disponibles</Link>}
   </div>
   <p className="muted">{offers.length>0?
    'La compra requiere confirmación expresa en Stripe; ningún módulo se asigna por regresar del pago.':
    'Esta página solo informa; no asigna módulos, no cambia el plan y no inicia cobros.'}</p>
  </section>
 </main></LocalizedContent>;
}
