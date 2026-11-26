import catalog from '../../lib/commercial/pricing-360-v2.json';
import PublicLink from './public-link';

const wholePesos = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: catalog.currency, maximumFractionDigits: 0,
});
const fractionalPesos = new Intl.NumberFormat('es-MX', {
  style: 'currency', currency: catalog.currency, minimumFractionDigits: 2,
});

function formatPrice(cents: number) {
  return (cents % 100 === 0 ? wholePesos : fractionalPesos).format(cents / 100);
}

function modulesForPlan(planIndex: number) {
  const plan = catalog.plans[planIndex];
  const added = catalog.modules.filter(module =>
    plan.key === 'free' ? module.freeAccess === 'limited' : module.includedFrom === plan.key
  );
  const inherited = catalog.modules.filter(module =>
    module.includedFrom !== null && catalog.plans.slice(0, planIndex).some(tier => tier.key === module.includedFrom)
  );
  return { added, inherited };
}

function ModuleList({ modules }: { modules: typeof catalog.modules }) {
  return <ul>{modules.map(module => <li key={module.key}>{module.label}</li>)}</ul>;
}

export default function PublicBusinessPricing() {
  return (
    <section className="gds-block public-section" id="planes-empresariales" aria-labelledby="business-plan-heading">
      <h2 id="business-plan-heading">Planes empresariales Garciloga 360°</h2>
      <p>Precios en MXN por usuario al mes, antes de impuestos. La anualidad se paga por adelantado y aplica un {catalog.annualDiscountPercent}% de descuento.</p>
      <div className="grid grid3">
        {catalog.plans.map((plan, index) => {
          const { added, inherited } = modulesForPlan(index);
          return (
            <article className="card" key={plan.key}>
              <h3 translate="no">{plan.label}</h3>
              <dl>
                <dt>Pago mensual</dt>
                <dd>{plan.customQuote && 'Desde '}<strong translate="no">{formatPrice(plan.monthlyCents)}</strong></dd>
                <dt>Equivalente mensual con pago anual</dt>
                <dd>{plan.customQuote && 'Desde '}<strong translate="no">{formatPrice(plan.annualMonthlyCents)}</strong></dd>
              </dl>
              {plan.key === 'free' && <p>Hasta {plan.maxSeats} empleados.</p>}
              {plan.customQuote && <p>Cotización personalizada.</p>}
              <h4>{plan.key === 'free' ? 'Módulos con acceso limitado' : 'Módulos que agrega este plan'}</h4>
              <ModuleList modules={added} />
              {inherited.length > 0 && (
                <details>
                  <summary>Ver {inherited.length} módulos de los planes anteriores</summary>
                  <ModuleList modules={inherited} />
                </details>
              )}
            </article>
          );
        })}
      </div>
      <p>Estas listas muestran el alcance previsto de cada plan. La propuesta comercial confirma la disponibilidad, los límites y el importe final para tu organización. Los contratos vigentes conservan sus condiciones.</p>
      <PublicLink className="btn accent" href="/contact">Solicitar una propuesta comercial</PublicLink>
    </section>
  );
}
