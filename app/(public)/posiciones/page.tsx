import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import PublicDevelopmentShowcase from '../../components/public-development-showcase';
import SuiteCta from '../../components/suite-cta';
import published from '../../../lib/position-curricula/published.json';
import {PUBLIC_PROGRAM_GUIDE} from '../../../lib/public-program-guide';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Posiciones', 'Posiciones con programa publicado en Garciloga: objetivos, niveles, proyectos y práctica de decisiones.', '/posiciones')); }

/** Public positions come only from the published catalogue. */
export default function Positions() {
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Posiciones</p>
      <h1>Posiciones con programa publicado</h1>
      <p>Cada posición incluye niveles, lecciones, evaluaciones, proyectos integradores y práctica de decisiones en Prisma.</p>
    </section>
    <section className="gds-block public-section" aria-label="Posiciones publicadas">
      <div className="suite-card-grid">{published.map(({key, title}) => <article className="card" key={key}><h2 translate="no">{title}</h2><p>{PUBLIC_PROGRAM_GUIDE[key as keyof typeof PUBLIC_PROGRAM_GUIDE].goal}</p><PublicLink className="btn secondary" href={'/programas/' + key}>Ver programa</PublicLink></article>)}</div>
      <div className="public-actions"><PublicLink className="btn accent" href="/programas">Explorar y comparar programas</PublicLink></div>
    </section>
    <PublicDevelopmentShowcase/>
    <SuiteCta title="Prepara a tu equipo por posición"/>
  </main></LocalizedContent>;
}
