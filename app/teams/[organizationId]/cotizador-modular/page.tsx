import Link from 'next/link';
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {enterpriseModularQuoteViewerEnabled} from '../../../../lib/enterprise-modular-preview-server';
import {enterpriseModularProductionReadOnlyAllowed} from '../../../../lib/enterprise-modular-readonly-policy';
import {enterpriseQuoteCustomerActionsEnabled} from '../../../../lib/enterprise-quote-customer-server';
import {enterpriseStripeTestCheckoutEnabled} from '../../../../lib/enterprise-stripe-test-checkout-server';
import {enterpriseTestSeatPreviewEnabled} from '../../../../lib/enterprise-test-seat-amendment-preview-server';
import {enterpriseQaSeatRequestsEnabled} from '../../../../lib/enterprise-qa-seat-request-server';
import ModularQuoteClient from './quote-client';
import Pricing360Preview from './pricing-360-preview';
import {qaCheckoutConfigured} from '../../../../lib/commercial/pricing-360-v21-qa-checkout-store.mjs';
import Pricing360QaStatus from './pricing-360-qa-status';
import {getPricingV21QaStatus} from '../../../../lib/commercial/pricing-360-v21-order-status-server';
import styles from './quote.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Cotizador modular · Garciloga',robots:{index:false,follow:false}};

/** Authorized organization managers only. No server billing operations. */
export default async function ModularQuotePage({params}:{params:Promise<{organizationId:string}>}){
 if(!enterpriseModularQuoteViewerEnabled())notFound();
 const productionReadOnly=enterpriseModularProductionReadOnlyAllowed();
 const {organizationId}=await params;
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)notFound();
 const internal=await isPlatformInternalOrganization(organizationId);
 const qaStatus=!internal&&!productionReadOnly?await getPricingV21QaStatus(organizationId):null;
 return <main className={styles.page}>
   <nav className={styles.breadcrumbs} aria-label="Ruta de navegación">
     <Link href={'/teams/'+organizationId}>Mi empresa</Link>
     <span aria-hidden="true">/</span>
     <Link href={'/teams/'+organizationId+'/mi-plan'}>Mi plan</Link>
     <span aria-hidden="true">/</span>
     <strong>Cotizador modular</strong>
   </nav>
   <header className={styles.hero}>
     <p className={styles.eyebrow}>Garciloga · Cotizador 360°</p>
     <header className="gx-heading"><h1>Diseña tu plataforma, a tu medida</h1></header>
     <p>{productionReadOnly?'Compara precios orientativos y módulos. Esta simulación no constituye una oferta vinculante ni habilita pagos o licencias.':'Explora la propuesta de planes y módulos con anualidad anticipada. No modifica tu contrato ni activa compras.'}</p>
   </header>
   {internal?<section className={styles.panel}><h2>Organización interna de Garciloga</h2><p>Esta organización está exenta de cobros y no requiere una cotización comercial.</p></section>:
     <><Pricing360QaStatus status={qaStatus}/><Pricing360Preview organizationId={organizationId} qaCheckoutEnabled={qaCheckoutConfigured(process.env)&&(qaStatus?.kind==='empty'||qaStatus?.kind==='reserved')}/>{!productionReadOnly&&<details className={styles.panel}><summary>Herramientas de prueba del catálogo anterior (solo QA)</summary><ModularQuoteClient organizationId={organizationId} productionReadOnly={productionReadOnly}
       customerActionsEnabled={!productionReadOnly&&enterpriseQuoteCustomerActionsEnabled()}
       testCheckoutEnabled={enterpriseStripeTestCheckoutEnabled()}
       testSeatPreviewEnabled={enterpriseTestSeatPreviewEnabled()}
       qaSeatRequestsEnabled={enterpriseQaSeatRequestsEnabled()}/></details>}</>}
   <p className={styles.disclaimer}>Vista de simulación del nuevo catálogo, pendiente de validación operativa y configuración de cobros. Tu acceso vigente no cambia.</p>
 </main>;
}
