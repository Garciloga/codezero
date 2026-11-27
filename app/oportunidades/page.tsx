import { notFound, redirect } from "next/navigation";
import LocalizedContent from "../components/localization/server";
import OpportunitiesBoard from "../components/opportunities-board";
import OpportunityPurchase from '../components/opportunity-purchase';
import {opportunityPrice} from '../../lib/opportunity-pricing';
import { translatedMetadata } from "../../lib/localization/metadata";
import { workspaceEnabled } from "../../lib/workspace-sandbox";
import { workspaceUser } from "../../lib/workspace-server";
import { hasOpportunitiesAccess, opportunitiesEnabled } from "../../lib/opportunities-server";
import { TAX_YEAR } from "../../lib/opportunities-tax";
import "./oportunidades.css";
import { Button } from "../ui";

export async function generateMetadata() { return translatedMetadata({ title: "Mis oportunidades", robots: { index: false, follow: false } }); }

export default async function OpportunitiesPage({searchParams}:{searchParams:Promise<{pago?:string}>}) {
  if (!workspaceEnabled() || !opportunitiesEnabled()) notFound();
  const session = await workspaceUser(); if (!session) redirect("/login");
  if (!(await hasOpportunitiesAccess(session))) return <LocalizedContent><main className="wrap gx-page opp-page">
    <header className="gx-heading"><p className="gx-eyebrow">MÓDULO PREMIUM</p><h1>Mis oportunidades</h1></header>
    <OpportunityPurchase cents={opportunityPrice(session.profile.plan_name??'free')} pending={(await searchParams).pago==='pendiente'}/>
  </main></LocalizedContent>;
  return <main className="wrap gx-page opp-page" data-experience="oportunidades">
    <LocalizedContent><header className="gx-heading"><p className="gx-eyebrow">TU BÚSQUEDA DE EMPLEO</p><h1>Mis oportunidades</h1><p>Encuentra vacantes, da seguimiento a cada proceso y compara ofertas por lo que de verdad te queda.</p></header></LocalizedContent>
    <OpportunitiesBoard taxYear={TAX_YEAR.year} taxNotes={[...TAX_YEAR.notes]} />
    <details className="card"><summary>Precio y suscripción de Mis oportunidades</summary><p>Precio normal: $60 MXN al mes. Pro: $48 MXN al mes (20% de descuento al contratar). Incluido en Enterprise.</p><form method="POST" action="/api/stripe/portal"><Button type="submit">Administrar suscripciones</Button></form></details>
  </main>;
}
