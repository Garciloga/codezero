import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import LocalizedContent from "../components/localization/server";
import OpportunitiesBoard from "../components/opportunities-board";
import { translatedMetadata } from "../../lib/localization/metadata";
import { workspaceEnabled } from "../../lib/workspace-sandbox";
import { workspaceUser } from "../../lib/workspace-server";
import { hasOpportunitiesAccess, opportunitiesEnabled } from "../../lib/opportunities-server";
import { TAX_YEAR } from "../../lib/opportunities-tax";
import "./oportunidades.css";

export async function generateMetadata() { return translatedMetadata({ title: "Mis oportunidades", robots: { index: false, follow: false } }); }

export default async function OpportunitiesPage() {
  if (!workspaceEnabled() || !opportunitiesEnabled()) notFound();
  const session = await workspaceUser(); if (!session) redirect("/login");
  if (!(await hasOpportunitiesAccess(session))) return <LocalizedContent><main className="wrap gx-page opp-page">
    <header className="gx-heading"><p className="gx-eyebrow">MÓDULO PREMIUM</p><h1>Mis oportunidades</h1></header>
    <section className="card"><h2>Lleva toda tu búsqueda de empleo en un solo lugar</h2><p>Vacantes, seguimiento de cada proceso, resultados, comparador de ofertas y una estimación de cuánto te queda al mes. Está incluido en Pro y Enterprise, o como complemento.</p><p><Link className="btn" href="/modules">Ver planes y complementos</Link></p></section>
  </main></LocalizedContent>;
  return <main className="wrap gx-page opp-page" data-experience="oportunidades">
    <LocalizedContent><header className="gx-heading"><p className="gx-eyebrow">TU BÚSQUEDA DE EMPLEO</p><h1>Mis oportunidades</h1><p>Encuentra vacantes, da seguimiento a cada proceso y compara ofertas por lo que de verdad te queda.</p></header></LocalizedContent>
    <OpportunitiesBoard taxYear={TAX_YEAR.year} taxNotes={[...TAX_YEAR.notes]} />
  </main>;
}
