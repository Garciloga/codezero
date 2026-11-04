import Link from 'next/link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {SuiteSkillsVisual, SuiteDecisionTreeVisual} from '../../components/suite-visuals';
import {TALENT_SERVICES} from '../../../lib/public-suite';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Garciloga Talent', 'Búsqueda especializada, assessment, scorecards e inteligencia de talento conectados con la formación por puesto.', '/garciloga-talent')); }

export default function GarcilogaTalent() {
  return <LocalizedContent><main className="wrap public-home suite-page">
    <section className="public-section">
      <p className="public-eyebrow">Garciloga Talent</p>
      <h1>Contrata con evidencia, desarrolla con continuidad</h1>
      <p>Garciloga Talent conecta búsqueda, evaluación y desarrollo: los criterios con los que eliges a una persona son los mismos con los que después la acompañas. Cada empresa solicita una posición del catálogo; Garciloga realiza personalmente el headhunting y presenta candidatos autorizados. No operamos una bolsa de empleo.</p>
      <div className="public-actions">
       {process.env.TALENT_ON_DEMAND_ENABLED==='1'&&<><Link prefetch={false} className="btn accent" href="/talent/on-demand">HeadHunting On Demand</Link><Link prefetch={false} className="btn secondary" href="/talent/on-demand">Talent On Demand · pago por uso</Link></>}
       <Link prefetch={false} className="btn secondary" href="/talent/empresa">Talent empresarial actual</Link>
       <Link prefetch={false} className="btn secondary" href="/talent/planes">Suscripciones Talent</Link>
       <Link prefetch={false} className="btn secondary" href="/contact">Contactar a ventas</Link>
      </div>
    </section>
    <section className="public-section" aria-labelledby="talent-services-title">
      <h2 id="talent-services-title">Tres modalidades, un solo Garciloga Talent</h2>
      <div className="suite-card-grid">
       <article className="card"><h3>HeadHunting On Demand</h3><p>Garciloga realiza la búsqueda y las evaluaciones. Honorarios únicamente por contratación confirmada y condiciones firmadas.</p></article>
       <article className="card"><h3>Talent On Demand</h3><p>Herramientas de evaluación por vacante o proyecto, sin pago recurrente obligatorio.</p></article>
       <article className="card"><h3>Talent Empresarial</h3><p>Suscripción para equipos con reclutamiento continuo y uso de capacidades integradas en la suite.</p></article>
      </div>
      <div className="suite-card-grid">{TALENT_SERVICES.map((s, i) => <article className="card" key={s.name}><span className="public-step-number">{'0' + (i + 1)}</span><h3 translate="no">{s.name}</h3><p>{s.detail}</p></article>)}</div>
    </section>
    <section className="public-section" aria-labelledby="talent-visuals">
      <h2 id="talent-visuals">Evaluación con criterios visibles</h2>
      <div className="suite-visual-grid"><SuiteSkillsVisual/><SuiteDecisionTreeVisual/></div>
      <p className="muted">Las recomendaciones son revisadas por personas. Garciloga Talent no garantiza contrataciones ni retención y trata los datos de candidatos con consentimiento.</p>
    </section>
    <SuiteCta title="Habla con Garciloga Talent"/>
  </main></LocalizedContent>;
}
