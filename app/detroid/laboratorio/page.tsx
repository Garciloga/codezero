import orbit from '../../components/orbit-surface.module.css';
import Link from 'next/link';
import '../../design-system/app-components.css';
import LocalizedContent from '../../components/localization/server';
import {prismaManagementEnabled} from '../../../lib/detroid/enterprise/management-server';
import {notFound,redirect} from 'next/navigation';
import {corporatePrismaSession,prismaLaboratoryEnabled} from '../../../lib/detroid/enterprise/runtime-server';
import {SealedCorporateDashboard} from '../../components/detroid/experience/enterprise-dashboard';
import {localeContext} from '../../../lib/localization/server';
export const dynamic='force-dynamic';
export const metadata={title:'Laboratorio Prisma · Garciloga',robots:{index:false,follow:false}};
export default async function PrismaLaboratory({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 if(!prismaLaboratoryEnabled())notFound();
 const q=await searchParams,org=q.organization_id,month=q.month;
 if(Object.keys(q).some(k=>!['organization_id','month'].includes(k))||typeof org!=='string'||
  !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(org)||typeof month!=='string'||!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))notFound();
 const session=await corporatePrismaSession();if(!session)redirect('/login');
 try{
  const [report,{locale}]=await Promise.all([session.analytics.report(session.actorId,org,month),localeContext()]);
  return <LocalizedContent><main className={"wrap "+orbit.surface} style={{paddingBlock:24}}><form action="/detroid/laboratorio" method="get" className={orbit.filters}><input type="hidden" name="organization_id" value={org}/><label>Cohorte mensual sellada<input name="month" type="month" defaultValue={month} required/></label><button type="submit" className={orbit.button}>Consultar cohorte</button></form>{prismaManagementEnabled()&&<a href="/detroid/gestion">Gestionar laboratorio y asignaciones</a>}<SealedCorporateDashboard report={report} locale={locale}/></main></LocalizedContent>;
 }catch(error){
  if(error instanceof Error&&['NOT_FOUND','FORBIDDEN'].includes(error.message))notFound();
  return <LocalizedContent><main className="wrap gx-page gds-app">
   <header className="gx-heading"><p className="gx-eyebrow">PRISMA · LABORATORIO</p><h1>Laboratorio Prisma</h1></header>
   <section className="card" style={{display:'grid',gap:12,justifyItems:'start'}}>
    <h2 style={{margin:0}}>Informe no disponible</h2>
    <p role="status" style={{margin:0}}>El informe sellado no está disponible. Vuelve a consultar más tarde.</p>
    {prismaManagementEnabled()&&<Link prefetch={false} className="btn secondary" href="/detroid/gestion">Gestionar laboratorio y asignaciones</Link>}
   </section>
  </main></LocalizedContent>;
 }
}
