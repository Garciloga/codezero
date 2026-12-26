import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {SuiteSkillsVisual, SuiteDecisionTreeVisual} from '../../components/suite-visuals';
import {TALENT_SERVICES} from '../../../lib/public-suite';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Garciloga Talent', 'Búsqueda especializada, assessment, scorecards e inteligencia de talento conectados con la formación por puesto.', '/garciloga-talent')); }

export default function GarcilogaTalent() {
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Garciloga Talent</p>
      <h1>Contrata con evidencia, desarrolla con continuidad</h1>
      <p>Garciloga Talent conecta búsqueda, evaluación y desarrollo: los criterios con los que eliges a una persona son los mismos con los que después la acompañas. No operamos una bolsa de empleo. {process.env.TALENT_ON_DEMAND_ENABLED==='1'&&'Además de Talent empresarial recurrente, puedes contratar HeadHunting por éxito o evaluaciones por uso con consentimiento individual.'}</p>
      <div className="public-actions">{process.env.TALENT_ON_DEMAND_ENABLED==='1'&&<PublicLink className="btn accent" href="/talent/on-demand">Talent y HeadHunting On Demand</PublicLink>}<PublicLink className="btn secondary" href="/talent/empresa">Solicitar Talent empresarial</PublicLink><PublicLink className="btn secondary" href="/talent/planes">Planes de Talent</PublicLink></div>
    </section>
    <section className="gds-block public-section" aria-labelledby="talent-services-title">
      <h2 id="talent-services-title">Servicios</h2>
      <div className="suite-card-grid">{TALENT_SERVICES.map((s, i) => <article className="card" key={s.name}><span className="public-step-number">{'0' + (i + 1)}</span><h3 translate="no">{s.name}</h3><p>{s.detail}</p></article>)}</div>
    </section>
    <section className="gds-block public-section" aria-labelledby="talent-visuals">
      <h2 id="talent-visuals">Evaluación con criterios visibles</h2>
      <div className="suite-visual-grid"><SuiteSkillsVisual/><SuiteDecisionTreeVisual/></div>
      <p className="muted">Las recomendaciones son revisadas por personas. Garciloga Talent no garantiza contrataciones ni retención y trata los datos de candidatos con consentimiento.</p>
    </section>
    <SuiteCta title="Habla con Garciloga Talent"/>
  </main></LocalizedContent>;
}
