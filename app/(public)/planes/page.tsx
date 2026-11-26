import PublicLink from '../../components/public-link';
import PublicBusinessPricing from '../../components/public-business-pricing';
import LocalizedContent from '../../components/localization/server';
import SuiteCta from '../../components/suite-cta';
import {getPublicPlans} from '../../../lib/public-plans-server';
import {planPrice} from '../../../lib/public-plans';
import {publicMetadata} from '../../../lib/public-metadata';
import {translatedMetadata} from '../../../lib/localization/metadata';
import '../../components/suite-visuals.css';
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata('Planes', 'Compara los precios y módulos de los planes empresariales y de formación individual de Garciloga.', '/planes')); }

const PLAN_LABEL: Record<string, string> = {free: 'Free', starter: 'Starter', pro: 'Pro'};

/** Plan hub for the public individual and business catalogs. */
export default async function Plans() {
  const plans = await getPublicPlans();
  return <LocalizedContent><main className="wrap gds-page public-home suite-page">
    <section className="gds-block gds-page-intro public-section">
      <p className="public-eyebrow">Planes</p>
      <h1>Contrata la suite a la medida de tu organización</h1>
      <p>Compara los precios por usuario y los módulos de cada plan empresarial. Consulta también las opciones de formación individual.</p>
    </section>
    <section className="gds-block public-section" aria-labelledby="plans-tracks">
      <h2 id="plans-tracks">Tres formas de empezar</h2>
      <div className="suite-card-grid">
        <article className="card"><p className="public-eyebrow">Para personas</p><h3>Free, Starter y Pro</h3><p>Starter y Pro tienen modalidades mensual y anual vigentes. Compara los importes y condiciones en Precios.</p>
          {plans ? <ul className="suite-list">{plans.map(p => <li key={p.name}><span translate="no">{PLAN_LABEL[p.name]}</span>{' · '}<span translate="no">{planPrice(p.price_monthly_cents)}</span></li>)}</ul> : <p>Consulta los importes vigentes en Precios.</p>}
          <PublicLink className="btn accent" href="/pricing">Comparar y contratar</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para equipos</p><h3>Garciloga Free</h3><p>Crea una organización gratuita para hasta cinco empleados. El acceso depende de las funciones habilitadas y de los permisos de tu equipo.</p>
          <PublicLink className="btn accent" href="/organizations/free">Crear empresa gratis</PublicLink></article>
        <article className="card"><p className="public-eyebrow">Para empresas</p><h3>Nuevos planes empresariales</h3><p>Compara las tarifas por usuario y solicita una propuesta para confirmar los módulos disponibles para tu organización.</p>
          <div className="public-actions"><PublicLink className="btn accent" href="/contact">Solicitar una propuesta comercial</PublicLink></div></article>
      </div>
    </section>
    <PublicBusinessPricing />
    <SuiteCta title="¿Necesitas ayuda para elegir?"/>
  </main></LocalizedContent>;
}
