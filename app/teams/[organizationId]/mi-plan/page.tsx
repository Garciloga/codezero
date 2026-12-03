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
import {proposedPlan} from '../../../../lib/plan-layout-catalog.ts';
import pricingCatalog from '../../../../lib/commercial/pricing-360-v2.json';
import {proposedPlansPreview} from '../../../../lib/plan-layout-preview.ts';
import {readPlanLayoutContext} from '../../../../lib/plan-layout-server.ts';
import {catalogItem} from '../../../../lib/commercial-catalog.ts';
import type {PlanLayoutServerContext} from '../../../../lib/plan-layout-context.ts';
import {composeLayout} from '../../../../lib/plan-layout-composer.ts';
import {layoutLabel} from '../../../../lib/plan-layout-i18n.ts';
import {isProposedPlanKey} from '../../../../lib/plan-layout-catalog.ts';
import EnterpriseCheckoutPicker from './enterprise-checkout-picker';
import {certifiedEnterpriseOffers} from '../../../../lib/enterprise-live-storefront-server.ts';
import "../../../design-system/tokens.css";
import "../../../design-system/app-components.css";
import "../team-governance.css";





export const dynamic='force-dynamic';
export const metadata={title:'Mi plan y mis módulos · Garciloga',robots:{index:false,follow:false}};
const labels:Readonly<Record<BaseKey,string>>={free:'Free',starter:'Starter',pro:'Pro',enterprise:'Enterprise'};


/**
 * Commercial discovery, not entitlement enforcement or authorization.
 * Contract status is read from the signed-in owner's RLS-scoped session.
 */
export default async function CompanyPlan({params}:{params:Promise<{organizationId:string}>}){
 const {organizationId:org}=await params;
 const ctx=await companyContext(org);
 if(!ctx)notFound();
 // Colaboradores: vista de solo lectura con los derechos que su sesión puede leer (RLS). Sin contrato, precios ni compras.
 if(!ctx.manager)return <MemberPlanView org={org} company={ctx.company.name} member={await readPlanLayoutContext(ctx.supabase,org,ctx.user.id)}/>;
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
 return <LocalizedContent><main className="wrap team-development-page gx-page gds-app team-governance team-plan">
  <nav aria-label="Ruta de mi plan" className={styles.breadcrumbs}>
   <Link href={'/teams/'+org}>Mi empresa</Link><span aria-hidden="true">/</span>
   <Link href={'/teams/'+org+'/modules'}>Módulos</Link><span aria-hidden="true">/</span>
   <strong>Mi plan</strong>
  </nav>
  <header className="gx-heading"><p className="gx-eyebrow">Garciloga 360° · Matriz comercial</p><h1>Mi plan y mis módulos</h1>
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
  {proposedPlansPreview(process.env)&&!internal&&await (async()=>{
   // Ampliaciones: solo para un plan 360° verificado (RLS); mismo compositor que el menú. Nunca concede nada.
   const owned=await readPlanLayoutContext(ctx.supabase,org,ctx.user.id);
   if(!owned||owned.contract!=='verified'||!owned.plan||!isProposedPlanKey(owned.plan))return null;
   const ups=composeLayout([],{session:'resolved',organizationId:org,...owned,role:'owner',flags:{},locale:'es-MX',theme:'system',proposedPlansActive:true}).upgrades;
   if(!ups.length)return null;
   return <section className="card" aria-labelledby="ampliar-360">
    <h2 id="ampliar-360">Ampliar tu plan</h2>
    <p className="muted">Lo que agregaría cada plan superior. Cualquier cambio requiere tu confirmación y conserva tu contrato hasta entonces.</p>
    <ul>{ups.map(u=><li key={u.plan}><strong>{u.name}</strong>: {u.adds.map(m=>layoutLabel('es-MX',m)).join(', ')}</li>)}</ul>
   </section>;
  })()}
  {proposedPlansPreview(process.env)&&!internal&&<section className="card" aria-labelledby="propuesta-360">
    <h2 id="propuesta-360">Nuevos planes Garciloga 360°</h2>
    <p>Precios en MXN por usuario al mes, antes de impuestos. La anualidad se paga por adelantado y aplica un {pricingCatalog.annualDiscountPercent}% de descuento. Tu contrato vigente conserva sus condiciones.</p>
    <div className={styles.scroller} role="region" tabIndex={0} aria-label="Nuevos planes, desplazable horizontalmente">
     <table className={styles.matrix}>
      <caption>Precios por usuario</caption>
      <thead><tr><th scope="col">Plan</th><th scope="col">Anual (equivalente mensual)</th><th scope="col">Mensual flexible</th></tr></thead>
      <tbody>{pricingCatalog.plans.map(plan=>{
       const mxn=(cents:number)=>(cents/100).toLocaleString('es-MX',{style:'currency',currency:pricingCatalog.currency});
       const prefix=plan.customQuote?'Desde ':'';
       return <tr key={plan.key}><th scope="row">{plan.label}</th><td>{prefix}{mxn(plan.annualMonthlyCents)}</td><td>{prefix}{mxn(plan.monthlyCents)}</td></tr>;
      })}</tbody>
     </table>
    </div>
    <Link href="/planes#planes-empresariales">Ver los planes empresariales</Link>
   </section>}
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

const memberPlanName:Readonly<Record<string,string>>={free:'Free',starter:'Starter',pro:'Pro',enterprise:'Enterprise'};
/** Read-only plan summary for collaborators: only verified rows their own session can read. */
function MemberPlanView({org,company,member}:{org:string;company:string;member:PlanLayoutServerContext|null}){
 const verified=member?.contract==='verified';
 const modules=verified?member!.entitlements.filter(k=>!k.startsWith('plan_')).map(k=>catalogItem(k)?.name??k):[];
 return <LocalizedContent><main className="wrap" style={{paddingBlock:32}}>
  <nav aria-label="Ruta de mi plan" className={styles.breadcrumbs}>
   <Link href={'/teams/'+org}>Mi empresa</Link><span aria-hidden="true">/</span><strong>Mi plan</strong>
  </nav>
  <header className="gx-heading"><p className="gx-eyebrow">{company}</p><h1>Mi plan y mis módulos</h1></header>
  <section className={styles.summary} aria-label="Resumen del plan de tu empresa">
   <article className="card">
    <p className="muted">Plan de tu empresa</p>
    <h2>{verified?(member!.plan?(memberPlanName[member!.plan]??proposedPlan(member!.plan)?.name??'Plan administrado por tu empresa'):'Plan administrado por tu empresa'):'Plan por verificar'}</h2>
    <p>{verified?'Lo administra tu empresa. Para cambios, habla con tu administrador.':'No pudimos verificar el plan desde esta sesión; no significa que hayas perdido acceso.'}</p>
   </article>
   <article className="card">
    <p className="muted">Tu seat</p>
    <h2>{!verified?'—':member!.seats.userHasSeat?'Asignado':'Sin seat asignado'}</h2>
    <p>{verified&&!member!.seats.userHasSeat?'Pide a tu administrador que te asigne un seat para usar los módulos de tu empresa.':'Lo que ves también depende de tu rol y de los permisos de tu empresa.'}</p>
   </article>
  </section>
  <section className="card" aria-labelledby="modulos-activos">
   <h2 id="modulos-activos">Módulos activos de tu empresa</h2>
   {modules.length?<ul>{modules.map(m=><li key={m}>{m}</li>)}</ul>:<p className="muted">{verified?'Tu empresa no tiene módulos adicionales activos.':'Sin información verificada por ahora.'}</p>}
  </section>
 </main></LocalizedContent>;
}
