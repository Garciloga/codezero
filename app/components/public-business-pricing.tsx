import catalog from '../../lib/commercial/pricing-360-v2.json';
import LocalizedContent from './localization/server';
import PublicLink from './public-link';
import styles from './public-business-pricing.module.css';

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

const moduleDescriptions: Readonly<Record<string, string>> = {
  organization: 'Organiza a tus empleados por puesto y equipo, y consulta la estructura de tu empresa.',
  time_tracking: 'Registra entradas, salidas y descansos. Consulta la jornada y las incidencias de asistencia.',
  time_off: 'Solicita y aprueba ausencias. Consulta saldos y el calendario de tu equipo.',
  documents: 'Comparte y consulta documentos laborales según los permisos de cada persona.',
  pocket: 'Consulta la jornada, solicita ausencias y abre tus documentos desde el móvil.',
  advanced_policies: 'Configura horarios, turnos, descansos y reglas de aprobación para tus equipos.',
  presence_shield: 'Valida registros de asistencia con GPS y códigos QR dinámicos según la política de cada sede.',
  signatures: 'Solicita firmas en documentos laborales y consulta su estado.',
  performance: 'Configura evaluaciones con retroalimentación de responsables, compañeros y colaboradores.',
  people_analytics: 'Consulta indicadores de personas para identificar tendencias y orientar decisiones.',
  onboarding: 'Organiza las actividades de incorporación y salida, con responsables y seguimiento.',
  one_on_ones: 'Organiza reuniones individuales y da seguimiento a los acuerdos de cada conversación.',
  academy: 'Asigna formación por puesto y consulta el avance de los participantes.',
  prisma: 'Practica decisiones en simulaciones y revisa sus consecuencias y la evidencia de aprendizaje.',
  skills: 'Consulta competencias, evidencias y el historial profesional de cada participante.',
  growth: 'Da seguimiento a planes de desarrollo, mentoría interna y oportunidades de movilidad.',
  business_intelligence: 'Consulta indicadores y mapas para identificar brechas y necesidades de desarrollo.',
  succession: 'Visualiza la preparación de personas para puestos clave y explora opciones de sucesión.',
  enterprise_support: 'Define con Garciloga el alcance del soporte prioritario y las integraciones acordadas en tu propuesta.',
};

function ModuleList({ modules }: { modules: typeof catalog.modules }) {
  return (<LocalizedContent>
    <ul className={styles.moduleList}>
      {modules.map(module => (
        <li key={module.key}>
          <details className={styles.moduleDetail}>
            <summary className={styles.disclosure}>
              <span>{module.label}</span>
              <span className={styles.chevron} aria-hidden="true" />
            </summary>
            <p>{moduleDescriptions[module.key]}</p>
          </details>
        </li>
      ))}
    </ul>
  </LocalizedContent>);
}

export default function PublicBusinessPricing() {
  return (<LocalizedContent>
    <section className={`gds-block public-section ${styles.pricing}`} id="planes-empresariales" aria-labelledby="business-plan-heading">
      <h2 id="business-plan-heading">Planes empresariales Garciloga 360°</h2>
      <p>Precios en MXN por usuario al mes, antes de impuestos. La anualidad se paga por adelantado y aplica un {catalog.annualDiscountPercent}% de descuento.</p>
      <div className={styles.planGrid}>
        {catalog.plans.map((plan, index) => {
          const { added, inherited } = modulesForPlan(index);
          return (
            <article className={`card ${styles.planCard}`} data-featured={plan.key === '360' || undefined} key={plan.key}>
              <h3 translate="no">{plan.label}</h3>
              <dl className={styles.priceGrid}>
                <div>
                  <dt>Mensual</dt>
                  <dd>{plan.customQuote && 'Desde '}<strong translate="no">{formatPrice(plan.monthlyCents)}</strong></dd>
                </div>
                <div>
                  <dt>Al mes con anualidad</dt>
                  <dd>{plan.customQuote && 'Desde '}<strong translate="no">{formatPrice(plan.annualMonthlyCents)}</strong></dd>
                </div>
              </dl>
              {plan.key === 'free' && <p>Hasta {plan.maxSeats} empleados.</p>}
              {plan.customQuote && <p>Cotización personalizada.</p>}
              <h4 className={styles.moduleHeading}>{plan.key === 'free' ? 'Módulos con acceso limitado' : 'Módulos que agrega este plan'}</h4>
              <ModuleList modules={added} />
              {inherited.length > 0 && (
                <details className={styles.inherited}>
                  <summary className={styles.disclosure}>
                    <span>Ver {inherited.length} {inherited.length === 1 ? 'módulo heredado' : 'módulos heredados'}</span>
                    <span className={styles.chevron} aria-hidden="true" />
                  </summary>
                  <ModuleList modules={inherited} />
                </details>
              )}
            </article>
          );
        })}
      </div>
      <p>Abre un módulo para ver qué puedes hacer con él. El catálogo muestra el alcance previsto de cada plan. La propuesta comercial confirma la disponibilidad, los límites y el importe final para tu organización. Los contratos vigentes conservan sus condiciones.</p>
      <PublicLink className="btn accent" href="/contact">Solicitar una propuesta comercial</PublicLink>
    </section>
  </LocalizedContent>);
}
