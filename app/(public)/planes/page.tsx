import PublicLink from '../../components/public-link';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {getPublicPlans} from '../../../lib/public-plans-server';
import {planPrice} from '../../../lib/public-plans';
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
      <p>Estamos actualizando nuestros planes empresariales. Solicita una propuesta para conocer las condiciones aplicables a tu organización. La formación individual y Talent se contratan por separado.</p>
    </section>
    <section className="gds-block public-section" aria-labelledby="plans-tracks">
      <h2 id="plans-tracks">Tres formas de empezar</h2>
      <div className="suite-card-grid">
        <article className="card"><p className="public-eyebrow">Para personas</p><h3>Free, Starter y Pro</h3><p>Starter y Pro tienen modalidades mensual y anual vigentes. Compara los importes y condiciones en Precios.</p>
          {plans ? <ul className="suite-list">{plans.map(p => <li key={p.name}><span translate="no">{PLAN_LABEL[p.name]}</span>{' · '}<span translate="no">{planPrice(p.price_monthly_cents)}</span></li>)}</ul> : <p>Consulta los importes vigentes en Precios.</p>}
          <PublicLink className="btn accent" href="/pricing">Comparar y contratar</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para equipos</p><h3>Garciloga Free</h3><p>Crea una organización gratuita para hasta cinco empleados. El acceso depende de las funciones habilitadas y de los permisos de tu equipo.</p>
          <PublicLink className="btn accent" href="/organizations/free">Crear empresa gratis</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para empresas</p><h3>Nuevos planes empresariales</h3><p>Essential, Professional, Garciloga 360° y Enterprise: nueva estructura en preparación. El alcance y los módulos se confirman en una propuesta comercial; todavía no se habilitan nuevos cobros desde esta página.</p>
          <div className="public-actions"><PublicLink className="btn accent" href="/contact">Solicitar una propuesta comercial</PublicLink></div></article>
      </div>
    </section>
    <section className="gds-block public-section card" aria-labelledby="plans-talent">
      <p className="public-eyebrow">Garciloga Talent</p>
      <h2 id="plans-talent">Suscripciones de Talent</h2>
      <p>Suscripción independiente de la formación individual y de la nueva oferta empresarial. Precios mensuales antes de impuestos. Selecciona tu plan para elegir empresa, periodo y revisar el importe final en Stripe antes de pagar.</p>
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
