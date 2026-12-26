import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {SUITE_AUDIENCES, SUITE_SOLUTIONS} from '../../../lib/public-suite';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Soluciones', 'Soluciones de Garciloga para personas, equipos y empresas, agrupadas por beneficio empresarial.', '/soluciones')); }

export default function Solutions() {
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Soluciones</p>
      <h1>Funcionalidades agrupadas por beneficio empresarial</h1>
      <p>Cada solución reúne módulos existentes de la plataforma. Su acceso depende del plan contratado, la configuración de la organización y los permisos de cada rol.</p>
      <nav className="suite-anchor-nav" aria-label="Soluciones">{SUITE_SOLUTIONS.map(s => <a className="pill" key={s.id} href={'#' + s.id}>{s.title}</a>)}</nav>
    </section>
    <section className="gds-block public-section" aria-labelledby="sol-audiences">
      <h2 id="sol-audiences">Elige según quién eres</h2>
      <div className="suite-card-grid">{SUITE_AUDIENCES.map(a => <article className="card" id={a.id} key={a.id}><p className="public-eyebrow">{a.title}</p><h3>{a.promise}</h3><ul className="suite-list">{a.items.map(i => <li key={i}>{i}</li>)}</ul><PublicLink className="btn secondary" href={a.href}>{a.cta}</PublicLink></article>)}</div>
    </section>
    {SUITE_SOLUTIONS.map(s => <section className="gds-block public-section card" id={s.id} key={s.id} aria-labelledby={'sol-' + s.id}>
      <p className="public-eyebrow">{s.audience}</p>
      <h2 id={'sol-' + s.id}>{s.title}</h2>
      <p><strong>{s.benefit}</strong></p>
      <div className="suite-card-grid">{s.modules.map(m => <div className="suite-module" key={m.name}><h4>{m.name}</h4><p>{m.detail}</p></div>)}</div>
    </section>)}
    <SuiteCta/>
  </main></LocalizedContent>;
}
