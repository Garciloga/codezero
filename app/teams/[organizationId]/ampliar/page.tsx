import Link from 'next/link';
import {notFound} from 'next/navigation';
import {companyContext} from '../../../../lib/company-server';
import {isPlatformInternalOrganization} from '../../../../lib/platform-internal-server';
import {businessModuleReleased} from '../../../../lib/business-operations/release';
import {createAdminSupabase} from '../../../../lib/admin';
import {COMMERCIAL_CATALOG,sellableNow} from '../../../../lib/commercial-catalog';
import {commercialEnabled,serverReadiness,organizationBase} from '../../../../lib/commercial-billing-server';
import LocalizedContent from '../../../components/localization/server';
import CompanyModulesCheckout from './modules-checkout';
import {buttonClass} from '../../../ui';
import styles from '../licensing.module.css';

export const dynamic='force-dynamic';
export const metadata={title:'Ampliar mi plan empresarial · Garciloga',robots:{index:false,follow:false}};

export default async function CompanyUpgrade({params,searchParams}:{params:Promise<{organizationId:string}>;searchParams:Promise<{checkout?:string}>}){
 const {organizationId}=await params;
 const {checkout}=await searchParams;
 const ctx=await companyContext(organizationId);
 if(!ctx||!ctx.manager)notFound();
 if(await isPlatformInternalOrganization(organizationId))return <LocalizedContent>
  <main className={`wrap ${styles.page}`}>
   <Link href={'/teams/'+organizationId}>Volver a mi organización</Link>
   <header className={styles.header}>
    <div className="gx-heading"><p className="gx-eyebrow">GARCILOGA · Enterprise interno</p><h1>Tu organización no necesita suscripción</h1></div>
    <p>La empresa propietaria tiene acceso interno sin cargo, sin cuotas comerciales de empleados ni compras de complementos. Los permisos de cada colaborador continúan definidos por su rol y su pertenencia a esta empresa.</p>
   </header>
   <section className={styles.panel}><h2>Acceso Enterprise · No se necesita Stripe</h2>
    <p>Las licencias de esta organización son internas. No hay checkout, renovación, actualización de plan ni factura por adquirir módulos aquí.</p>
    <p>Los módulos que ya tienen implementación operativa pueden utilizarse sin contratar. Los desarrollos todavía en construcción conservan su estado real y no se presentan como certificados.</p>
   </section>
   <section className={styles.panel}><h2>Áreas de tu organización</h2><div className={styles.actions}>
    <Link className={buttonClass({})} href={'/teams/'+organizationId}>Mi empresa y equipo</Link>
    <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+organizationId+'/settings'}>Empleados, permisos y organigrama</Link>
    <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+organizationId+'/modules'}>Módulos empresariales</Link>
    <Link className={buttonClass({variant:'secondary'})} href={'/asistencia?empresa='+organizationId}>Clock In y Time Tracking empresarial</Link>
    {businessModuleReleased('operations')&&<Link className={buttonClass({variant:'secondary'})} href={'/business/operations/'+organizationId}>Operaciones 360</Link>}
    {businessModuleReleased('intelligence')&&<Link className={buttonClass({variant:'secondary'})} href={'/business/intelligence/'+organizationId}>Inteligencia empresarial</Link>}
    <Link className={buttonClass({variant:'secondary'})} href="/admin/crm">Harkat</Link>
   </div></section>
   <section className={styles.panel}><h2>Control de acceso</h2>
    <p>La excepción se aplica únicamente al propietario verificado y la organización interna Garciloga. Las empresas de clientes conservan sus planes, cuotas y cobros normales.</p>
   </section>
  </main>
 </LocalizedContent>;
 const db=createAdminSupabase();
 const base=await organizationBase(db,organizationId);
 const {data:contract}=await db.from('organization_contracts').select('seat_limit,plan_name,valid_until,active')
  .eq('organization_id',organizationId).maybeSingle();
 const usable=Boolean(contract?.active&&Date.parse(contract.valid_until)>Date.now());
 const {data:moduleSubscriptions,error:modulesError}=await db.from('organization_module_subscriptions')
   .select('module_key,quantity').eq('organization_id',organizationId).eq('source','stripe')
   .in('status',['active','trialing','past_due']);
 const current=(moduleSubscriptions??[]).map(s=>({key:s.module_key,quantity:s.quantity}));
 const activeKeys=new Set(current.map(s=>s.key));
 const ready=serverReadiness();
 const offers=!modulesError&&usable&&commercialEnabled()?COMMERCIAL_CATALOG.filter(o=>sellableNow(o,ready)&&
  (!o.requiresBase.length||o.requiresBase.includes(base))&&!o.includedIn.includes(base)&&!activeKeys.has(o.key))
   .map(o=>({key:o.key,name:o.name,priceCents:o.priceCents!,currency:o.currency,minSeats:o.minSeats,maxSeats:o.maxSeats,seatBased:o.seatBased})):
  [];
 return <LocalizedContent><main className={`wrap ${styles.page}`}>
   <Link href={'/teams/'+organizationId}>Volver al equipo</Link>
   <header className={styles.header}>
    <div className="gx-heading"><p className="gx-eyebrow">Garciloga · Ampliar empresa</p><h1 translate="no">{ctx.company.name}</h1></div>
    <p>Tu organización ya es empresarial. Puedes gestionar tus usuarios y contratar módulos que estén publicados, con precio aprobado y disponibles para tu plan.</p>
   </header>
   {checkout==='processing'&&<p role="status" className="card">Regresaste de Stripe. Las licencias se activarán únicamente cuando su webhook confirme el pago y los permisos. Consulta tu facturación antes de realizar otro checkout.</p>}
   {checkout==='cancel'&&<p role="status" className="card">No completaste el pago de módulos. No se activó ningún módulo adicional.</p>}
   <section className={styles.panel}>
    <h2>Suscripción empresarial</h2>
    <p>Plan: <strong>{base.toUpperCase()}</strong> · Licencias: <strong>{contract?.seat_limit??0}</strong> · Estado: {usable?'Contrato vigente':'Sin contrato empresarial activo'}.</p>
    <div className={styles.actions}><Link className={buttonClass({variant:'secondary'})} href="/teams/seats">Administrar plan y número de usuarios</Link>
      <Link className={buttonClass({variant:'secondary'})} href={'/teams/'+organizationId+'/modules'}>Módulos y licencias de mi equipo</Link><Link className={buttonClass({variant:'secondary'})} href={'/teams/'+organizationId+'/mi-plan'}>Comparar planes y módulos</Link></div>
   </section>
   {offers.length>0?<CompanyModulesCheckout organizationId={organizationId} offers={offers} current={current}/>:
    <section className={styles.panel}><h2>Módulos adicionales</h2>
     <p>{!usable?'Necesitas un plan empresarial activo antes de comprar módulos adicionales.':
      !commercialEnabled()?'La contratación automática de módulos no está habilitada en este entorno. Tu contrato actual sigue sin cambios.':
      'No hay módulos adicionales con precio y acceso disponibles para este plan en este momento.'}</p>
     <Link href="/modules">Explorar el catálogo de Garciloga</Link>
    </section>}
   <section className={styles.panel}><h2>Suite completa y Enterprise</h2>
    <p>Para funciones Enterprise, soluciones con contratación individual o módulos que aún no tienen precio aprobado, solicita una propuesta. No habilitamos acceso ni generamos cargos sin condiciones aceptadas.</p>
    <Link href="/help/tickets" className={buttonClass({variant:'secondary'})}>Solicitar ampliación Enterprise</Link>
   </section>
  </main></LocalizedContent>;
}
