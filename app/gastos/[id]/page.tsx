import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {formatMoney, isCurrency, minorToDecimal} from "../../../lib/expenses/policy";
import {expenseConfig, loadExpense} from "../../../lib/expenses/server";
import {linkableTrips, tripName} from "../../../lib/trips/server";
import {DecisionPanel} from "../client-tools";
import {ExpenseForm} from "../expense-form";
import {History, StatusPill, Unavailable, day, moment} from "../parts";
import {ReceiptsPanel} from "../receipts-panel";
import s from "../../documentos/documentos.module.css";
import g from "../gastos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Detalle del gasto", robots: {index: false, follow: false}};

export default async function GastoPage({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{empresa?: string}>}) {
  const {id} = await params, {empresa} = await searchParams, ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const [d, config] = await Promise.all([loadExpense(actor, id), expenseConfig(actor)]);
  if (!d) notFound();
  const [trips, trip] = await Promise.all([d.editable ? linkableTrips(actor, d.row.trip_id) : [], tripName(actor, d.row.trip_id)]);
  const tag = LANGUAGE_TAGS[(await localeContext()).locale], org = encodeURIComponent(ctx.organizationId), e = d.row, mine = d.relation === "OWNER";
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · GASTOS</p>
      <h1 translate="no">{e.concept}</h1>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/gastos?empresa=" + org + (mine ? "" : "&vista=aprobar")}>Volver a Gastos</Link></div>
    </section>
    {e.decision_reason && <section className={s.panel}><h2>{e.status === "REJECTED" ? "Motivo del rechazo" : mine ? "Te pidieron corregirlo" : "Motivo de la devolución"}</h2>
      <p className={s.quote} translate="no">{e.decision_reason}</p>{mine && e.status === "RETURNED" && <p className={s.muted}>Edita el gasto o sus recibos y vuelve a enviarlo.</p>}</section>}
    <section className={s.panel}>
      <div className={g.bar}><span className={g.amount + " " + g.big} translate="no">{formatMoney(e.amount_minor, e.currency, tag)}</span><StatusPill status={e.status}/></div>
      <dl className={g.facts}>
        {!mine && <div><dt>Persona</dt><dd translate="no">{d.owner.name}</dd></div>}
        <div><dt>Fecha del gasto</dt><dd>{day(e.spent_on, tag)}</dd></div>
        <div><dt>Categoría</dt><dd translate="no">{config?.categories.find(c => c.id === e.category_id)?.name ?? "—"}</dd></div>
        {e.merchant && <div><dt>Comercio</dt><dd translate="no">{e.merchant}</dd></div>}
        {trip && <div><dt>Viaje</dt><dd><Link prefetch={false} href={"/viajes/" + e.trip_id + "?empresa=" + org} translate="no">{trip}</Link></dd></div>}
        {e.submitted_at && <div><dt>Enviado</dt><dd>{moment(e.submitted_at, tag)}</dd></div>}
        {d.approver && <div><dt>Le toca decidir a</dt><dd>{d.approver === "ADMIN" ? "Una persona administradora" : <span translate="no">{d.approver}</span>}</dd></div>}
        {d.decidedBy && e.decided_at && <div><dt>Decidió</dt><dd><span translate="no">{d.decidedBy}</span> · {moment(e.decided_at, tag)}</dd></div>}
        {e.note && <div><dt>Nota</dt><dd translate="no">{e.note}</dd></div>}
      </dl>
      {e.status === "APPROVED" && <p className={s.muted}>Está autorizado. Garciloga no paga ni reembolsa: pregunta a tu empresa por el siguiente paso.</p>}
    </section>
    <ReceiptsPanel org={ctx.organizationId} expenseId={e.id} receipts={d.receipts} editable={d.editable} required={config?.receiptRequired === true}/>
    {d.editable && (config ? <ExpenseForm org={ctx.organizationId} receiptRequired={config.receiptRequired} trips={trips.map(x => ({id: x.id, label: x.destination + " · " + day(x.startsOn, tag)}))} existing={{id: e.id, version: e.version, isDraft: e.status === "DRAFT"}}
      categories={config.categories.filter(c => c.active || c.id === e.category_id)}
      initial={{concept: e.concept, categoryId: e.category_id, spentOn: e.spent_on, amount: minorToDecimal(e.amount_minor, e.currency), currency: isCurrency(e.currency) ? e.currency : "MXN", merchant: e.merchant ?? "", note: e.note ?? "", tripId: e.trip_id ?? ""}}/> : <Unavailable title="No pudimos preparar el formulario"/>)}
    <DecisionPanel kind="expense" org={ctx.organizationId} id={e.id} version={e.version} actions={d.actions.filter(a => a !== "submit")}/>
    <History items={d.history} tag={tag}/>
  </main></LocalizedServer>;
}
