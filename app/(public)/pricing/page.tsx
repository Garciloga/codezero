import { translatedMetadata } from '../../../lib/localization/metadata';
import LocalizedContent from "../../components/localization/server";
import PublicLink from '../../components/public-link';
import { publicMetadata } from "../../../lib/public-metadata";
import { getPublicPlans } from "../../../lib/public-plans-server";
import { createServerSupabase } from "../../../lib/supabase-server";
import { COMMERCIAL_REFERENCES } from "../../../lib/product-roadmap";
import PricingPlans from "../../components/pricing-plans";
import { getAnnualPrices } from "../../../lib/annual-plans-server";
import {TECHNICAL_ADDON_OFFERS} from "../../../lib/technical-addon-offers";
import '../../design-system/tokens.css';
import '../../design-system/public-components.css';

export async function generateMetadata() { return translatedMetadata(publicMetadata("Precios", "Compara los planes de Garciloga, sus precios en pesos mexicanos y sus límites mensuales.", "/pricing")); }
type PageProps = { searchParams: Promise<{ checkout?: string }> };

async function getCurrentPlan() {
  const supabase = await createServerSupabase();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return null;
  const { data, error } = await supabase.from("profiles").select("plan_name,status").eq("id", user.id).single();
  return !error && data?.status === "active" ? data.plan_name as string : null;
}
export default async function Pricing({ searchParams }: PageProps) {
  const [{ checkout }, plans, currentPlan, annual] = await Promise.all([searchParams, getPublicPlans(), getCurrentPlan(), getAnnualPrices()]);
  return <LocalizedContent><main className="wrap gds-page public-pricing">
    <section className="gds-block gds-page-intro public-section public-pricing-intro"><h1>Empieza gratis. Paga cuando quieras avanzar.</h1><p className="muted">Compara los planes y sus límites. Los importes se muestran en MXN; revisa el precio final, impuestos y condiciones antes de confirmar el pago. Consulta los plazos de cancelación aplicables.</p></section>
    {checkout === "cancelled" && <div className="notice" role="status"><b>Pago cancelado.</b><p>No se realizó ningún cargo. Puedes elegir un plan cuando quieras.</p></div>}
    {plans ? <PricingPlans plans={plans} currentPlan={currentPlan} annual={annual} /> : <section className="notice">
      <p role="alert">No pudimos cargar los planes. Intenta de nuevo o contacta a soporte.</p>
      <div className="public-actions"><a className="btn" href="/pricing">Reintentar</a><PublicLink className="btn secondary" href="/contact">Contacto</PublicLink></div>
    </section>}
    <section className="gds-block public-section technical-commercial-section" aria-labelledby="technical-addons-title"><span className="pill">Complementos · próximamente</span><h2 id="technical-addons-title">Programación e integraciones, a tu elección</h2><p>Garciloga se centra en el trabajo real. La programación es una especialización opcional. Estos precios han sido aprobados, pero aún no se pueden contratar ni generan pagos.</p><div className="grid grid3 technical-tier-grid">{TECHNICAL_ADDON_OFFERS.map(offer=><article key={offer.key} className="card"><h3>{offer.label}</h3><p className="technical-tier-price">${offer.priceCents/100} <small>MXN / {offer.unit} / mes</small></p><p>{offer.minimumSeats===1?"Complemento individual.":"Mínimo de cinco integrantes, como complemento al plan base."}</p></article>)}</div><p>Los accesos técnicos que ya forman parte de Starter, Pro y Enterprise permanecen sin modificaciones durante esta preparación.</p><PublicLink className="btn secondary" href="/roadmap">Ver estado de los complementos</PublicLink></section>
    <section className="public-dark public-enterprise"><h2>Equipos y empresas</h2><p>Organigrama, puestos y visibilidad de avance, competencias, fortalezas y áreas de mejora según el alcance de cada persona.</p><p>Contrata Starter o Pro por persona, con un mínimo de {COMMERCIAL_REFERENCES.minimumSeats} usuarios: tu cuenta y cuatro seats adicionales. Al confirmarse el pago se crea tu organización. Debes asignar roles y configurar permisos de visibilidad.</p><div className="public-actions"><PublicLink className="btn secondary" href="/companies">Para empresas</PublicLink><PublicLink className="btn accent" href="/teams/seats">Contratar por seats</PublicLink><PublicLink className="btn secondary" href="/contact">Propuesta Enterprise</PublicLink></div></section>
    <section className="gds-block public-section card"><span className="pill">Solicitudes disponibles</span><h2>Mentoría de puestos y procesos</h2><p>${COMMERCIAL_REFERENCES.mentoringMxn} MXN por {COMMERCIAL_REFERENCES.mentoringMinutes} minutos para trabajar decisiones, procesos y desarrollo en tu puesto. Sesiones sujetas a disponibilidad y confirmación; no se cobra por abrir una solicitud.</p><PublicLink className="btn secondary" href="/mentoring">Consultar disponibilidad</PublicLink></section>
    <section className="gds-block public-section card"><h2>Elige formación individual o para tu equipo</h2><p>Revisa los nueve programas por puesto, sus actividades y los límites de cada plan. Descargar Android no tiene costo y no sustituye una suscripción. Las funciones de Próximamente no se incluyen como prestaciones activas.</p><div className="public-actions"><PublicLink className="btn secondary" href="/programas">Comparar programas</PublicLink><PublicLink className="btn secondary" href="/descargas">Descargar Android</PublicLink></div></section><section className="gds-block public-section public-faq"><h2>Sobre los pagos</h2>
      <details open><summary>¿Qué pasa si cancelo?</summary><p>Consulta el procedimiento y los plazos de cancelación en <PublicLink href="/refunds">Cancelaciones y reembolsos</PublicLink>. El acceso al periodo ya pagado se respeta conforme a las condiciones aplicables.</p></details>
      <details><summary>¿Hay reembolsos?</summary><p>Consulta las condiciones y los casos que se revisan en <PublicLink href="/refunds">Cancelaciones y reembolsos</PublicLink>.</p></details>
      <details><summary>¿Dónde puedo revisar un cobro?</summary><p>Consulta el contacto de facturación en <PublicLink href="/refunds">Cancelaciones y reembolsos</PublicLink>.</p></details>
    </section>
  </main></LocalizedContent>;
}




