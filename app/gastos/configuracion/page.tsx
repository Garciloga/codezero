import LocalizedServer from "../../components/localization/server";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {expenseConfig, isAdminRole} from "../../../lib/expenses/server";
import {Unavailable} from "../parts";
import {ExpenseSettings} from "./settings-client";
import s from "../../documentos/documentos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Categorías y recibos", robots: {index: false, follow: false}};

/** Solo owner/admin. Para cualquier otra persona la página no existe. */
export default async function ConfiguracionGastosPage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {empresa} = await searchParams, ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor || !isAdminRole(actor)) notFound();
  const config = await expenseConfig(actor);
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · GASTOS</p><h1>Categorías y recibos</h1>
      <p className={s.lead}>Define qué categorías usa tu empresa y si el recibo es obligatorio.</p>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/gastos?empresa=" + encodeURIComponent(ctx.organizationId)}>Volver a Gastos</Link></div>
    </section>
    {config ? <ExpenseSettings org={ctx.organizationId} categories={config.categories} receiptRequired={config.receiptRequired}/> : <Unavailable title="No pudimos cargar la configuración"/>}
  </main></LocalizedServer>;
}
