import LocalizedServer from "../components/localization/server";
import {localeContext, serverTranslator} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../lib/employee-documents/server";
import {documentsPageContext} from "../../lib/employee-documents/page-context";
import {REVIEWABLE, SPEND_STATUS, STATUS_LABEL, formatMoney} from "../../lib/expenses/policy";
import {allowedView, companyPeople, isAdminRole, isLeaderRole, reviewees, type View} from "../../lib/expenses/server";
import {listTrips, readTripFilters} from "../../lib/trips/server";
import {StatusPill, Unavailable, day} from "../gastos/parts";
import {Button, DatePicker, Select} from "../ui";
import s from "../documentos/documentos.module.css";
import g from "../gastos/gastos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Viajes", robots: {index: false, follow: false}};
const TITLE: Record<View, string> = {mios: "Mis viajes", aprobar: "Por aprobar", empresa: "Empresa"};

/** Viajes: lo mío, lo que me toca aprobar y, para administración, toda la empresa. */
export default async function ViajesPage({searchParams}: {searchParams: Promise<Record<string, string | undefined>>}) {
  const q = await searchParams, ctx = await documentsPageContext(q.empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const t = await serverTranslator(), tag = LANGUAGE_TAGS[(await localeContext()).locale], org = encodeURIComponent(ctx.organizationId);
  const view = allowedView(actor, q.vista), f = readTripFilters(q, view), people = await companyPeople(actor), list = people ? await listTrips(actor, view, f, people) : null;
  const tabs: View[] = ["mios", ...(isAdminRole(actor) || isLeaderRole(actor) ? ["aprobar" as const] : []), ...(isAdminRole(actor) ? ["empresa" as const] : [])];
  const page = (n: number) => "/viajes?" + new URLSearchParams(Object.entries({...q, empresa: ctx.organizationId, vista: view, pagina: String(n)}).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")).toString();
  const filtered = Boolean(f.from || f.to || f.person || (q.estado && q.estado !== "todos"));
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · VIAJES</p>
      <h1>Viajes</h1>
      <p className={s.lead}>Pide autorización para un viaje de trabajo, guarda su itinerario y liga los gastos. Las reservaciones las haces tú por fuera y aquí las registras.</p>
      <div className={s.heroActions}>
        <Link className={s.ghostOnDark} href={"/viajes/nuevo?empresa=" + org}>Nuevo viaje</Link>
        <Link className={s.ghostOnDark} href={"/gastos?empresa=" + org}>Ir a Gastos</Link>
      </div>
    </section>
    {tabs.length > 1 && <nav className={g.tabs} aria-label="Vistas de viajes">{tabs.map(v => <Link key={v} prefetch={false} className={g.tab} aria-current={v === view ? "page" : undefined} href={"/viajes?empresa=" + org + "&vista=" + v}>{TITLE[v]}</Link>)}</nav>}
    {!list || !people ? <Unavailable title="No pudimos cargar los viajes"/> : <section className={s.panel}>
      <h2>{TITLE[view]}</h2>
      <details className={g.filters} open={filtered}><summary>Filtros</summary>
        <form method="get" action="/viajes" className={g.filterForm}>
          <input type="hidden" name="empresa" value={ctx.organizationId}/><input type="hidden" name="vista" value={view}/>
          <Select label="Estado" name="estado" defaultValue={f.status.length === 1 ? f.status[0] : "todos"} options={[{id: "todos", label: t("Todos")}, ...(view === "mios" ? SPEND_STATUS : REVIEWABLE).map(x => ({id: x, label: t(STATUS_LABEL[x])}))]}/>
          {view !== "mios" && <Select label="Persona" name="persona" defaultValue={f.person ?? ""} options={[{id: "", label: t("Todas")}, ...(view === "empresa" ? [...people.values()] : reviewees(actor, people)).map(p => ({id: p.userId, label: p.name}))]}/>}
          <DatePicker label="Desde" name="desde" defaultValue={f.from ?? undefined}/>
          <DatePicker label="Hasta" name="hasta" defaultValue={f.to ?? undefined}/>
          <div className={g.actions}><Button type="submit" variant="secondary">Aplicar filtros</Button><Button variant="ghost" href={"/viajes?empresa=" + org + "&vista=" + view}>Limpiar</Button></div>
        </form>
      </details>
      {list.rows.length ? <ul className={s.sigList}>{list.rows.map(r => <li key={r.id} className={s.sigItem} data-pending={view === "aprobar" && r.status === "SUBMITTED" ? "true" : "false"}>
        <div className={s.sigHead}>
          <Link prefetch={false} className={g.rowLink} href={"/viajes/" + r.id + "?empresa=" + org}>
            <strong translate="no">{r.destination}</strong>
            <small className={s.muted}>{view !== "mios" && <><span translate="no">{people.get(r.user_id)?.name ?? "—"}</span> · </>}{day(r.starts_on, tag)} – {day(r.ends_on, tag)}</small>
          </Link>
          <span className={g.side}><span className={g.amount} translate="no">{formatMoney(r.budget_minor, r.currency, tag)}</span><StatusPill status={r.status}/></span>
        </div>
      </li>)}</ul>
        : <div className={s.empty}><p><b>{filtered ? "No hay viajes con estos filtros" : view === "aprobar" ? "No tienes viajes por aprobar" : view === "empresa" ? "Tu empresa todavía no tiene viajes enviados" : "Todavía no tienes viajes"}</b></p>
            {view === "mios" && !filtered && <p>Empieza con «Nuevo viaje». Puedes guardarlo como borrador y enviarlo después.</p>}</div>}
      {(f.page > 1 || list.more) && <nav className={g.pager} aria-label="Páginas">
        {f.page > 1 ? <Link className={g.tab} prefetch={false} href={page(f.page - 1)}>Anteriores</Link> : <span/>}
        {list.more && <Link className={g.tab} prefetch={false} href={page(f.page + 1)}>Siguientes</Link>}
      </nav>}
    </section>}
  </main></LocalizedServer>;
}
