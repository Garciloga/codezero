import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {expenseConfig, todayMx} from "../../../lib/expenses/server";
import {linkableTrips} from "../../../lib/trips/server";
import {ExpenseForm} from "../expense-form";
import {Unavailable, day} from "../parts";
import s from "../../documentos/documentos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Nuevo gasto", robots: {index: false, follow: false}};

export default async function NuevoGastoPage({searchParams}: {searchParams: Promise<{empresa?: string; viaje?: string}>}) {
  const {empresa, viaje} = await searchParams, ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const [config, trips] = await Promise.all([expenseConfig(actor), linkableTrips(actor)]), tag = LANGUAGE_TAGS[(await localeContext()).locale];
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · GASTOS</p><h1>Nuevo gasto</h1>
      <p className={s.lead}>Guárdalo como borrador para seguir después, o envíalo a aprobación de una vez.</p>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/gastos?empresa=" + encodeURIComponent(ctx.organizationId)}>Volver a Gastos</Link></div>
    </section>
    {config ? <ExpenseForm org={ctx.organizationId} categories={config.categories.filter(c => c.active)} receiptRequired={config.receiptRequired} trips={trips.map(x => ({id: x.id, label: x.destination + " · " + day(x.startsOn, tag)}))}
      initial={{concept: "", categoryId: "", spentOn: todayMx(), amount: "", currency: "MXN", merchant: "", note: "", tripId: trips.some(x => x.id === viaje) ? viaje! : ""}}/> : <Unavailable title="No pudimos preparar el formulario"/>}
  </main></LocalizedServer>;
}
