import LocalizedServer from "./localization/server";
import Link from 'next/link';
import {DASHBOARD_PURPOSE} from '../../lib/product-narrative';

/** Compact explanation inside an already authorized dashboard; no extra data reads. */
export default function DashboardPurpose({audience}:{audience:keyof typeof DASHBOARD_PURPOSE}){
  const purpose=DASHBOARD_PURPOSE[audience];
  return <LocalizedServer><details className="inicio-card">
    <summary>{purpose.title}</summary><p>{purpose.description}</p>
    {audience==='personal'?<ul className="inicio-list">{DASHBOARD_PURPOSE.personal.items.map(item=><li key={item.href}><Link prefetch={false} className="inicio-stack" href={item.href}><strong>{item.title}</strong><small>{item.detail}</small></Link></li>)}</ul>:<ul>
      <li>Revisa el avance por puesto y las actividades asignadas.</li>
      <li>Distingue fortalezas revisadas, necesidades de refuerzo y falta de evidencia.</li>
      <li>Usa los reportes y las conversaciones de desarrollo para acordar próximos pasos.</li>
    </ul>}
    <p className="inicio-muted">Las vistas y herramientas dependen de tu rol y acceso. Los indicadores describen aprendizaje; los resultados de negocio se evalúan con sus propias mediciones.</p>
  </details></LocalizedServer>;
}
