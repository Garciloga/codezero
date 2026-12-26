import {randomUUID} from 'node:crypto';
import Link from 'next/link';
import {notFound,redirect} from 'next/navigation';
import {freeOrganizationForCurrentUser} from '../../../../../lib/free-organization-server';
import {usdBillingConfigured} from '../../../../../lib/billing-currency';
import LocalizedContent from '../../../../components/localization/server';
import FreeUpgradeForm from './upgrade-form';
import '../../../../design-system/app-components.css';

export const dynamic='force-dynamic';
export const metadata={title:'Mejorar mi organización · Garciloga',robots:{index:false,follow:false}};
export default async function UpgradeFreeOrg({params}:{
 params:Promise<{organizationId:string}>}){
 const {organizationId}=await params;
 const data=await freeOrganizationForCurrentUser(organizationId);
 if(!data)notFound();
 if(!data.isOwner)redirect('/organizations/free/'+organizationId);
 const minSeats=Math.max(5,1+data.occupied);
 const hasPlatformRole=data.session.profile.role==='owner';
 const enterpriseAvailable=process.env.GARCILOGA_ENTERPRISE_BASE_DIRECT_UPGRADE==='1'&&
  process.env.STRIPE_SECRET_KEY?.startsWith('sk_live_')===true;
 return <LocalizedContent><main className="wrap gx-page gds-app">
  <p><Link href={'/organizations/free/'+organizationId}>Volver a mi organización</Link></p>
  <header className="gx-heading"><p className="gx-eyebrow">Garciloga Free → Empresarial</p><h1>Conserva a tu equipo. Amplía tu plataforma.</h1>
   <p><strong translate="no">{data.organization.name}</strong> mantendrá su identidad, su responsable, sus empleados y las invitaciones vigentes cuando Stripe confirme el pago.</p>
  </header>
  <section className="gds-kpis" aria-label="Lo que conservas">
   <div className="card gds-kpi"><span className="gds-kpi-label">Usuarios actuales</span><strong className="gds-kpi-value">{data.members.length}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Invitaciones pendientes</span><strong className="gds-kpi-value">{data.invitations.length}</strong></div>
   <div className="card gds-kpi"><span className="gds-kpi-label">Mínimo de usuarios</span><strong className="gds-kpi-value">{minSeats}</strong></div>
  </section>
  <div className="gds-split">
   <div className="gds-split-main">
  {hasPlatformRole?
   <section className="card"><h2>Administración interna</h2><p>La cuenta propietaria de Garciloga no puede contratarse a sí misma mediante checkout público. Utiliza un contrato interno autorizado o una cuenta cliente verificada para probar esta conversión.</p><Link href="/admin/companies">Administración de compañías</Link></section>
   :<FreeUpgradeForm organizationId={organizationId} requestId={randomUUID()} minimumSeats={minSeats} allowUsd={usdBillingConfigured()} enterpriseAvailable={enterpriseAvailable}/>}
   </div>
   <aside className="gds-split-side">
  <section className="card">
   <h2>Lo que conservas</h2>
   <p>Tu organización y sus {data.members.length} usuarios actuales, más {data.invitations.length} invitaciones pendientes. Al terminar, podrás configurar cargos, equipos y permisos empresariales.</p>
   <p>El mínimo para conservarlos ahora es de <strong>{minSeats} usuarios en total</strong>. Los espacios gratuitos se bloquean temporalmente para nuevas altas mientras se verifica el pago.</p>
  </section>
  <section className="card"><h2>¿Se habilitan todas las funciones?</h2>
   <p>Starter, Pro y, cuando esté disponible, Enterprise Base se activan únicamente tras un pago verificado. Enterprise Base incluye contrato y cupo empresarial; los módulos premium requieren licencias independientes y no se conceden automáticamente.</p>
   <p>El pago debe estar confirmado; regresar de Stripe no activa nada por sí solo. Tus datos gratuitos no se eliminan.</p>
  </section>
   </aside>
  </div>
 </main></LocalizedContent>;
}
