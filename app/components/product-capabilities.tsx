import Link from 'next/link';
import PlatformValue from './platform-value';
import LocalizedContent from './localization/server';
import published from '../../lib/position-curricula/published.json';
import {PUBLIC_PROGRAM_GUIDE} from '../../lib/public-program-guide';

/** One multilingual capability presentation; role details use the published catalogue. */
export default function ProductCapabilities(){
 return <LocalizedContent><PlatformValue/>
  <section className="public-section" aria-label="Puestos del catálogo académico público">
   <details className="card"><summary>Puestos del catálogo académico público</summary>
    <p>Explora los objetivos de cada programa y consulta su temario, proyectos y condiciones de acceso.</p>
    <ul>{published.map(({key,title})=><li key={key}><Link prefetch={false} href={'/programas/'+key}>{title}</Link>: {PUBLIC_PROGRAM_GUIDE[key].goal}</li>)}</ul>
    <p>Las trayectorias especializadas de Prisma complementan la formación académica; cada recorrido conserva su propia disponibilidad.</p>
   </details>
  </section>
 </LocalizedContent>;
}
