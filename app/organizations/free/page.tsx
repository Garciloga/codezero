import styles from './free-organizations.module.css';
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {freeOrganizationsForCurrentUser,FREE_EMPLOYEE_LIMIT} from '../../../lib/free-organization-server';
import {platformInternalOrganizationForOwner} from '../../../lib/platform-internal-server';
import LocalizedContent from '../../components/localization/server';
import '../../design-system/app-components.css';
import { Button } from "../../ui";

export const metadata={title:'Organizaciones gratuitas · Garciloga',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
const messages:Record<string,string>={
 CREATED:'La organización se creó y quedó guardada.',
 ONE_FREE_ORGANIZATION:'Ya creaste una organización gratuita. Puedes entrar desde la lista.',
 EMAIL_UNVERIFIED:'Confirma tu correo electrónico y vuelve a intentarlo.',
 INVALID_NAME:'Escribe un nombre de 2 a 120 caracteres.',
 RATE_LIMITED:'Demasiadas solicitudes. Intenta más tarde.',
 FAILED:'No pudimos crear la organización. No se guardaron cambios.'
};
export default async function FreeOrganizations({searchParams}:{searchParams:Promise<{result?:string}>}){
 const data=await freeOrganizationsForCurrentUser().catch(()=>undefined);
 if(data===null)redirect('/login');
 const params=await searchParams;
 const internal=data?.session.profile.role==='owner'
  ?await platformInternalOrganizationForOwner(data.session.user.id):null;
 return <LocalizedContent><main className={`wrap gx-page gds-app ${styles.page}`}>
  <header className="gx-heading"><p className="gx-eyebrow">Garciloga · Organizaciones gratis</p><h1>Tu empresa puede empezar sin pagar</h1>
   <p>Organiza tu directorio e invita hasta {FREE_EMPLOYEE_LIMIT} empleados además de la cuenta responsable. Incluye Clock In, horas de trabajo, descansos y solicitudes de ausencia. Sin tarjeta, contrato ni cobros automáticos.</p>
  </header>
  {params.result&&<p role="status" className="gds-callout">{messages[params.result]??messages.FAILED}</p>}
  {!data?<section className="card"><h2>Configuración pendiente</h2>
    <p>La creación gratuita todavía no está disponible en este entorno. No intentes registrar un contrato de pago para continuar.</p>
   </section>:<div className={data.canCreate?'gds-split':'gds-stack'}>
   <div className="gds-split-main">
  {internal&&<section className="card"><h2>Tu organización Garciloga es interna · Enterprise</h2>
   <p>Tu organización propietaria ya tiene acceso empresarial interno sin cargos ni cupo gratuito de cinco empleados. Las cuentas Free de tus clientes conservan sus límites habituales.</p>
   <p className="gds-heading-actions"><Link className="btn" href={'/teams/'+internal.id}>Abrir mi organización sin limitaciones comerciales</Link>
   <Link className="btn secondary" href={'/teams/'+internal.id+'/settings'}>Administrar mis empleados y equipos</Link></p>
  </section>}
  {!internal&&<section className="card"><h2>Mis organizaciones gratuitas</h2>
   {data.organizations.length?
    <nav className="gds-link-grid" aria-label="Mis organizaciones gratuitas">{data.organizations.map(org=><Link key={org.id} href={'/organizations/free/'+org.id} translate="no">{org.name}</Link>)}</nav>:
    <p className="gds-empty-inline">Todavía no perteneces a ninguna organización gratuita.</p>}
  </section>}
  <IncludedCard/>
   </div>
   {data.canCreate&&<aside className="gds-split-side">
    <form className="card" action="/api/organizations/free" method="post">
     <h2>Crear organización gratis</h2>
     <input type="hidden" name="action" value="create"/>
     <label htmlFor="free-org-name">Nombre de tu empresa
      <input id="free-org-name" name="name" minLength={2} maxLength={120} placeholder="Mi organización" required/></label>
     <Button type="submit">Crear mi organización</Button>
     <p className="muted">Solo puedes crear una organización gratuita como responsable. Las invitaciones cuentan para el límite de 5 empleados.</p>
    </form>
   </aside>}
  </div>}
  {!data&&<IncludedCard/>}
  <p><Link href="/teams">Volver a Mis equipos</Link></p>
 </main></LocalizedContent>;
}
const included=['Alta de empresa','Directorio','Invitaciones','Clock In/Out','Time Tracking de 30 días','Time Off con aprobación','Exportación CSV básica'];
function IncludedCard(){
 return <section className="card"><h2>¿Qué incluye el plan gratuito?</h2>
  <ul className="gds-check-list">{included.map(item=><li key={item}>{item}</li>)}</ul>
  <p className="muted">Las evaluaciones corporativas, nómina, políticas avanzadas, módulos Talent, Harkat, automatizaciones y reportes empresariales requieren contratación independiente. Los datos de este espacio gratuito están separados de los espacios empresariales de pago.</p>
  <Link className="btn secondary" href="/companies">Explorar planes empresariales</Link>
 </section>;
}
