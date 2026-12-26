import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import {formatMoney, isCurrency, minorToDecimal} from "../../../lib/expenses/policy";
import {instantToLocal} from "../../../lib/trips/policy";
import {loadTrip, type TripItem} from "../../../lib/trips/server";
import {DecisionPanel} from "../../gastos/client-tools";
import {History, StatusPill, day, moment} from "../../gastos/parts";
import {ItineraryPanel, type ItemForm} from "../itinerary-panel";
import {TripForm} from "../trip-form";
import s from "../../documentos/documentos.module.css";
import g from "../../gastos/gastos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Detalle del viaje", robots: {index: false, follow: false}};
const HOME_ZONE = "America/Mexico_City";
/** Hora del lugar, en 12 h y con su diferencia respecto a UTC. */
const local = (iso: string, zone: string, tag: string) => new Date(iso).toLocaleString(tag, {weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: zone, timeZoneName: "short"})
  + " · " + zone.split("/").pop()!.replaceAll("_", " ");
const formOf = (i: TripItem): ItemForm => ({kind: i.kind, provider: i.provider, code: i.confirmation_code ?? "", startsAt: instantToLocal(i.starts_at, i.starts_tz), startsTz: i.starts_tz,
  endsAt: i.ends_at && i.ends_tz ? instantToLocal(i.ends_at, i.ends_tz) : "", endsTz: i.ends_tz ?? i.starts_tz, cost: i.cost_minor !== null && i.currency ? minorToDecimal(i.cost_minor, i.currency) : "", currency: i.currency ?? "MXN", note: i.note ?? ""});

export default async function ViajePage({params, searchParams}: {params: Promise<{id: string}>; searchParams: Promise<{empresa?: string}>}) {
  const {id} = await params, {empresa} = await searchParams, ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const d = await loadTrip(actor, id);
  if (!d) notFound();
  const tag = LANGUAGE_TAGS[(await localeContext()).locale], org = encodeURIComponent(ctx.organizationId), r = d.row, mine = d.relation === "OWNER", money = (n: string | number, c: string) => <span translate="no">{formatMoney(n, c, tag)}</span>;
  const zones = [...new Set([HOME_ZONE, ...Intl.supportedValuesOf("timeZone").filter(z => z.includes("/")), ...d.items.flatMap(i => [i.starts_tz, i.ends_tz ?? i.starts_tz])])];
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · VIAJES</p>
      <h1 translate="no">{r.destination}</h1>
      <div className={s.heroActions}>
        {mine && r.status === "APPROVED" && <Link className={s.ghostOnDark} href={"/gastos/nuevo?empresa=" + org + "&viaje=" + r.id}>Agregar gasto a este viaje</Link>}
        <Link className={s.ghostOnDark} href={"/viajes?empresa=" + org + (mine ? "" : "&vista=aprobar")}>Volver a Viajes</Link>
      </div>
    </section>
    {r.decision_reason && <section className={s.panel}><h2>{r.status === "REJECTED" ? "Motivo del rechazo" : mine ? "Te pidieron corregirlo" : "Motivo de la devolución"}</h2><p className={s.quote} translate="no">{r.decision_reason}</p></section>}
    {d.absence && <p className={g.flag} role="note">{mine ? "Estas fechas se cruzan con una ausencia tuya ya aprobada. Revísalas: no cambiamos ni el viaje ni la ausencia." : "Estas fechas se cruzan con una ausencia aprobada de la persona. No cambiamos ni el viaje ni la ausencia."}</p>}
    {d.absence === null && <p className={g.flag} role="note">No pudimos comprobar si el viaje se cruza con una ausencia aprobada.</p>}
    <section className={s.panel}>
      <div className={g.bar}><span className={g.amount + " " + g.big}>{money(r.budget_minor, r.currency)}</span><StatusPill status={r.status}/></div>
      <dl className={g.facts}>
        {!mine && <div><dt>Persona</dt><dd translate="no">{d.owner.name}</dd></div>}
        <div><dt>Fecha de salida</dt><dd>{day(r.starts_on, tag)}</dd></div><div><dt>Fecha de regreso</dt><dd>{day(r.ends_on, tag)}</dd></div>
        {r.submitted_at && <div><dt>Enviado</dt><dd>{moment(r.submitted_at, tag)}</dd></div>}
        {d.approver && <div><dt>Le toca decidir a</dt><dd>{d.approver === "ADMIN" ? "Una persona administradora" : <span translate="no">{d.approver}</span>}</dd></div>}
        {d.decidedBy && r.decided_at && <div><dt>Decidió</dt><dd><span translate="no">{d.decidedBy}</span> · {moment(r.decided_at, tag)}</dd></div>}
        <div><dt>Motivo del viaje</dt><dd translate="no">{r.purpose}</dd></div>
      </dl>
    </section>
    <DecisionPanel kind="trip" org={ctx.organizationId} id={r.id} version={r.version} actions={d.actions.filter(a => a !== "submit")}/>
    <ItineraryPanel org={ctx.organizationId} tripId={r.id} editable={d.itinerary} zones={d.itinerary ? zones : []}
      items={d.items.map(i => ({id: i.id, version: i.version, filename: i.filename, starts: local(i.starts_at, i.starts_tz, tag), ends: i.ends_at && i.ends_tz ? local(i.ends_at, i.ends_tz, tag) : null, cost: i.cost_minor !== null && i.currency ? formatMoney(i.cost_minor, i.currency, tag) : null, form: formOf(i)}))}
      blank={{kind: "FLIGHT", provider: "", code: "", startsAt: "", startsTz: HOME_ZONE, endsAt: "", endsTz: HOME_ZONE, cost: "", currency: r.currency, note: ""}}/>
    <section className={s.panel}>
      <h2>Presupuesto y gastos</h2>
      <p className={s.muted}>Compara los gastos ligados a este viaje. Cada moneda va por separado, sin convertir. El costo de las reservaciones no se suma aquí: regístralo como gasto si lo pagaste tú.</p>
      <ul className={g.totals}>{d.budget.map(b => <li key={b.currency}><b translate="no">{b.currency}</b><dl>
        {b.budget !== null && <div><dt>Presupuesto</dt><dd>{money(b.budget, b.currency)}</dd></div>}
        <div><dt>Gastos aprobados</dt><dd>{money(b.approved, b.currency)}</dd></div>
        <div><dt>En aprobación</dt><dd>{money(b.submitted, b.currency)}</dd></div>
        <div><dt>{mine ? "Borradores y devueltos" : "Devueltos"}</dt><dd>{money(b.pending, b.currency)}</dd></div>
        {b.difference !== null && <div><dt>{b.over ? "Excede el presupuesto por" : "Presupuesto menos aprobado"}</dt><dd>{money(b.difference.replace("-", ""), b.currency)}</dd></div>}
      </dl></li>)}</ul>
      {d.expenses.length > 0 && <ul className={s.sigList}>{d.expenses.map(e => <li key={e.id} className={s.sigItem}><div className={s.sigHead}>
        <Link prefetch={false} className={g.rowLink} href={"/gastos/" + e.id + "?empresa=" + org}><strong translate="no">{e.concept}</strong><small className={s.muted}>{day(e.spent_on, tag)}</small></Link>
        <span className={g.side}><span className={g.amount}>{money(e.amount_minor, e.currency)}</span><StatusPill status={e.status}/></span>
      </div></li>)}</ul>}
      {!d.expenses.length && <p className={s.muted}>{r.status === "APPROVED" ? "Todavía no hay gastos ligados." : "Podrás ligar gastos cuando el viaje esté aprobado."}</p>}
    </section>
    {d.editable && <TripForm org={ctx.organizationId} existing={{id: r.id, version: r.version, status: r.status as "DRAFT" | "RETURNED" | "APPROVED"}}
      initial={{destination: r.destination, purpose: r.purpose, startsOn: r.starts_on, endsOn: r.ends_on, budget: minorToDecimal(r.budget_minor, r.currency), currency: isCurrency(r.currency) ? r.currency : "MXN"}}/>}
    <History items={d.history} tag={tag}/>
  </main></LocalizedServer>;
}
