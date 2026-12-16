import PublicLink from '../../../components/public-link';
import LocalizedContent from '../../../components/localization/server';
import SuiteCta from '../../../components/suite-cta';
import {SCREENING_PUBLIC} from '../../../../lib/public-suite';
import {BILLING_MODES, BILLING_MODE_LABEL} from '../../../../lib/screening/model';
import {screeningEnabled} from '../../../../lib/screening/feature';
import {publicMetadata} from '../../../../lib/public-metadata';
import {translatedMetadata} from '../../../../lib/localization/metadata';
import '../../../components/suite-visuals.css';
import '../../../design-system/tokens.css';
import '../../../design-system/public-components.css';

export async function generateMetadata() {
  return translatedMetadata(publicMetadata('Garciloga Background Screening',
    'Verificación de antecedentes laborales con consentimiento, revisión humana e informes verificables para empresas investigadoras y áreas de talento.',
    '/productos/background-screening'));
}

/**
 * Página comercial pública. Todo lo que describe existe en app/screening y sus portales. No publica precios
 * (requieren aprobación del propietario), no afirma certificaciones y no presenta conectores con instituciones
 * como activos: esos dependen de contratos y autorización legal.
 */
export default function BackgroundScreeningPage() {
  const live = screeningEnabled();
  const p = SCREENING_PUBLIC;
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Garciloga Background Screening</p>
      <span className="pill">{live ? 'Disponible bajo contrato' : 'En preparación · acceso por invitación'}</span>
      <h1>Verificación de antecedentes con consentimiento y revisión humana</h1>
      <p>Una plataforma para empresas investigadoras y áreas de talento: expedientes, referencias laborales, revisión documental, control de calidad e informes con código de autenticidad. Cada resultado lo revisa y documenta una persona; no emitimos calificaciones automáticas ni recomendaciones de contratación.</p>
      <div className="public-actions">
        <PublicLink className="btn accent" href="/contact">Solicitar demostración</PublicLink>
        <PublicLink className="btn secondary" href="/productos">Ver todos los productos</PublicLink>
      </div>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-modulos">
      <h2 id="bs-modulos">Qué incluye</h2>
      <div className="suite-card-grid">{p.modules.map(m => <article className="card" key={m.name}><h3>{m.name}</h3><p>{m.detail}</p></article>)}</div>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-flujo">
      <h2 id="bs-flujo">Cómo funciona</h2>
      <ol>{p.steps.map(s => <li key={s}>{s}</li>)}</ol>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-audiencias">
      <h2 id="bs-audiencias">Para quién</h2>
      <div className="suite-card-grid">{p.audiences.map(a => <article className="card" key={a.title}><span className="pill">{a.tag}</span><h3>{a.title}</h3><p>{a.detail}</p></article>)}</div>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-principios">
      <h2 id="bs-principios">Principios de privacidad y cumplimiento</h2>
      <ul>{p.principles.map(x => <li key={x}>{x}</li>)}</ul>
      <p>Garciloga no declara certificaciones que no tiene. Cada empresa es responsable de la base legal de las verificaciones que solicita en su país.</p>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-paises">
      <h2 id="bs-paises">Países y fuentes</h2>
      <div className="suite-card-grid">{p.countries.map(c => <article className="card" key={c.name}><h3>{c.name}</h3><p>{c.detail}</p></article>)}</div>
      <p>Las consultas directas a instituciones oficiales se habilitan solo con contrato, credenciales y autorización legal. Mientras tanto, la verificación se basa en documentos, referencias y confirmaciones de las propias instituciones.</p>
    </section>

    <section className="gds-block public-section" aria-labelledby="bs-modelos">
      <h2 id="bs-modelos">Modelos de contratación</h2>
      <p>Elige el modelo que se ajusta a tu operación. Los precios se cotizan por país, volumen y servicios; no se publican tarifas fijas.</p>
      <ul className="suite-tag-list">{BILLING_MODES.map(m => <li key={m}>{BILLING_MODE_LABEL[m]}</li>)}</ul>
      <p>Las personas candidatas y los usuarios de empresas cliente no necesitan licencia. Las licencias aplican a los operadores de la empresa investigadora.</p>
    </section>

    <SuiteCta title="Conversemos sobre tu operación de verificación"/>
  </main></LocalizedContent>;
}
