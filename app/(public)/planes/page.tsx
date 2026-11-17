import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {getPublicPlans} from '../../../lib/public-plans-server';
import {planPrice} from '../../../lib/public-plans';
import {COMMERCIAL_REFERENCES} from '../../../lib/product-roadmap';
import {PLANS as TALENT_PLANS} from '../../../lib/talent/finance/catalog';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Planes', 'Planes de Garciloga para personas, equipos y empresas, y suscripciones de Garciloga Talent.', '/planes')); }

const PLAN_LABEL: Record<string, string> = {free: 'Free', starter: 'Starter', pro: 'Pro'};

/** Plan hub. Academy prices come from the live public plans; Talent prices from its billing catalogue. */
export default async function Plans() {
  const plans = await getPublicPlans();
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Planes</p>
      <h1>Contrata la suite a la medida de tu organización</h1>
      <p>Importes en MXN. Revisa el precio final, impuestos y condiciones en el checkout antes de confirmar el pago.</p>
    </section>
    <section className="gds-block public-section" aria-labelledby="plans-tracks">
      <h2 id="plans-tracks">Tres formas de empezar</h2>
      <div className="suite-card-grid">
        <article className="card"><p className="public-eyebrow">Para personas</p><h3>Free, Starter y Pro</h3><p>Starter y Pro tienen modalidades mensual y anual vigentes. Compara los importes y condiciones en Precios.</p>
          {plans ? <ul className="suite-list">{plans.map(p => <li key={p.name}><span translate="no">{PLAN_LABEL[p.name]}</span>{' · '}<span translate="no">{planPrice(p.price_monthly_cents)}</span></li>)}</ul> : <p>Consulta los importes vigentes en Precios.</p>}
          <PublicLink className="btn accent" href="/pricing">Comparar y contratar</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para equipos</p><h3>Contratación por seats</h3><p>Starter o Pro por persona con un mínimo de {COMMERCIAL_REFERENCES.minimumSeats} usuarios. Al confirmarse el pago se crea tu organización.</p>
          <PublicLink className="btn accent" href="/teams/seats">Contratar por seats</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para empresas</p><h3>Enterprise Base y módulos</h3><p>Enterprise Base desde $40 MXN por usuario al mes, con un mínimo de cinco seats. Los módulos y bundles adicionales requieren una propuesta independiente hasta completar su certificación.</p>
          <div className="public-actions"><PublicLink className="btn accent" href="/teams/seats">Contratar Enterprise Base</PublicLink><PublicLink className="btn secondary" href="/contact">Solicitar módulos</PublicLink></div></article>
      </div>
    </section>
    <section className="gds-block public-section card" aria-labelledby="plans-talent">
      <p className="public-eyebrow">Garciloga Talent</p>
      <h2 id="plans-talent">Suscripciones de Talent</h2>
      <p>Suscripción independiente de tu plan educativo o como complemento de Enterprise. Precios mensuales antes de impuestos. Selecciona tu plan para elegir empresa, periodo y revisar el importe final en Stripe antes de pagar.</p>
      <div className="suite-card-grid">{Object.entries(TALENT_PLANS).map(([key, p]) => <article className="card" key={key}><h3 translate="no">{p.name}</h3>
        <p><span translate="no">{planPrice(p.standalone)}</span>{' '}<span>al mes · independiente</span></p>
        <p><span translate="no">{planPrice(p.enterprise)}</span>{' '}<span>al mes · complemento Enterprise</span></p>
        <p className="muted"><span translate="no">{p.users + ' · ' + p.vacancies + ' · ' + p.profiles}</span>{' '}<span>usuarios · encargos · perfiles</span></p>
        <PublicLink className="btn accent" href={`/talent/planes?plan=${key}#checkout-${key}`} aria-label={`Elegir ${p.name} y continuar al pago seguro con Stripe`}>Elegir {p.name} · Pagar con Stripe</PublicLink></article>)}</div>
      <div className="public-actions"><PublicLink className="btn accent" href="/talent/planes">Comparar todos los planes de Talent</PublicLink><PublicLink className="btn secondary" href="/garciloga-talent">Conocer Garciloga Talent</PublicLink></div>
    </section>
    <SuiteCta title="¿Necesitas ayuda para elegir?"/>
  </main></LocalizedContent>;
}
