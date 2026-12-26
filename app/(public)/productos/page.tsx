import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {SuiteAnalyticsVisual, SuiteDashboardVisual, SuiteDecisionTreeVisual, SuiteSkillsVisual} from '../../components/suite-visuals';
import {SUITE_PRODUCTS} from '../../../lib/public-suite';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Productos', 'Productos de la suite Garciloga: Academy, Prisma, Skills Intelligence, Growth Suite, Orbit Analytics y Garciloga Talent.', '/productos')); }

export default function Products() {
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Productos</p>
      <h1>Productos que se conectan según tu acceso</h1>
      <p>Empieza con uno y suma los demás cuando tu organización lo necesite. Todos comparten identidad, permisos y datos de cada empresa.</p>
    </section>
    <section className="gds-block public-section" aria-label="Productos">
      <div className="suite-card-grid">{SUITE_PRODUCTS.map(p => <article className="card" key={p.name}><span className="pill">{p.tag}</span><h2 translate="no">{p.name}</h2><p>{p.detail}</p><PublicLink className="btn secondary" href={p.href}>Conocer más</PublicLink></article>)}</div>
    </section>
    <section className="gds-block public-section" aria-labelledby="prod-visuals">
      <h2 id="prod-visuals">Vistas del producto</h2>
      <div className="suite-visual-grid"><SuiteDashboardVisual/><SuiteDecisionTreeVisual/><SuiteSkillsVisual/><SuiteAnalyticsVisual/></div>
    </section>
    <SuiteCta/>
  </main></LocalizedContent>;
}
