import 'server-only';
import Link from 'next/link';
import {readPocketWorkforceAccess} from '../../lib/pocket/workforce-access';

/** Independent Time Off shortcut. This is presentation only: the leave route
 * and API always revalidate membership, employee identity and entitlements. */
export default async function InicioTimeOff({organizationId}:{organizationId:string|null}){
 if(!organizationId)return null;
 const {canRequestTimeOff,canManageTimeOff}=await readPocketWorkforceAccess(organizationId);
 if(!canRequestTimeOff&&!canManageTimeOff)return null;
 const query='?empresa='+encodeURIComponent(organizationId);
 const href='/time-off'+query+(canRequestTimeOff?'#leave-new-title':'');
 return <section className="inicio-card inicio-timeoff-entry" aria-labelledby="inicio-timeoff-title">
  <div>
   <p className="inicio-timeoff-kicker">TIME OFF · VACACIONES Y AUSENCIAS</p>
   <h2 id="inicio-timeoff-title">Solicita tus días libres</h2>
   <p className="inicio-muted">{canRequestTimeOff?'Vacaciones, permisos, saldos y seguimiento de solicitudes, sin entrar al reloj.':'Configura políticas y gestiona las solicitudes de tu empresa.'}</p>
  </div>
  <Link prefetch={false} className="inicio-btn" href={href}>
   {canRequestTimeOff?'Solicitar días':'Administrar Time Off'}
  </Link>
 </section>;
}
