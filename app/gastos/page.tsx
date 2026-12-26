import LocalizedServer from "../components/localization/server";
import {localeContext, serverTranslator} from "../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../lib/localization/shared";
import type {Metadata} from "next";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../lib/employee-documents/server";
import {documentsPageContext} from "../../lib/employee-documents/page-context";
import {CURRENCIES, REVIEWABLE, SPEND_STATUS, STATUS_LABEL, formatMoney} from "../../lib/expenses/policy";
import {allowedView, companyPeople, expenseConfig, isAdminRole, isLeaderRole, listExpenses, readFilters, reviewees, type View} from "../../lib/expenses/server";
import {Button, DatePicker, Select} from "../ui";
import {StatusPill, Unavailable, day} from "./parts";
import s from "../documentos/documentos.module.css";
import g from "./gastos.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {title: "Gastos", robots: {index: false, follow: false}};
const TITLE: Record<View, string> = {mios: "Mis gastos", aprobar: "Por aprobar", empresa: "Empresa"};

/** Gastos: lo mío, lo que me toca aprobar y, para administración, toda la empresa. */
export default async function GastosPage({searchParams}: {searchParams: Promise<Record<string, string | undefined>>}) {
  const q = await searchParams, ctx = await documentsPageContext(q.empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const t = await serverTranslator(), tag = LANGUAGE_TAGS[(await localeContext()).locale], org = encodeURIComponent(ctx.organizationId);
  const view = allowedView(actor, q.vista), filters = readFilters(q, view);
  const [people, config] = await Promise.all([companyPeople(actor), expenseConfig(actor)]);
  const list = people && config ? await listExpenses(actor, view, filters, people) : null;
  const tabs: View[] = ["mios", ...(isAdminRole(actor) || isLeaderRole(actor) ? ["aprobar" as const] : []), ...(isAdminRole(actor) ? ["empresa" as const] : [])];
  const category = new Map((config?.categories ?? []).map(c => [c.id, c.name])), statuses = view === "mios" ? SPEND_STATUS : REVIEWABLE;
  const page = (n: number) => "/gastos?" + new URLSearchParams(Object.entries({...q, empresa: ctx.organizationId, vista: view, pagina: String(n)}).filter((e): e is [string, string] => typeof e[1] === "string" && e[1] !== "")).toString();
  const filtered = Boolean(filters.category || filters.currency || filters.from || filters.to || filters.person || (q.estado && q.estado !== "todos"));
  const currencies = [...new Set((list?.totals ?? []).map(x => x.currency))];
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · GASTOS</p>
      <h1>Gastos</h1>
      <p className={s.lead}>Registra lo que gastaste por trabajo, agrega tus recibos y envíalo a aprobación. Aprobado significa autorizado: aquí no se hacen pagos.</p>
      <div className={s.heroActions}>
        <Link className={s.ghostOnDark} href={"/gastos/nuevo?empresa=" + org}>Nuevo gasto</Link>
        <Link className={s.ghostOnDark} href={"/viajes?empresa=" + org}>Ir a Viajes</Link>
        {isAdminRole(actor) && <Link className={s.ghostOnDark} href={"/gastos/configuracion?empresa=" + org}>Categorías y recibos</Link>}
      </div>
    </section>
    {tabs.length > 1 && <nav className={g.tabs} aria-label="Vistas de gastos">{tabs.map(v => <Link key={v} prefetch={false} className={g.tab} aria-current={v === view ? "page" : undefined} href={"/gastos?empresa=" + org + "&vista=" + v}>{TITLE[v]}</Link>)}</nav>}
    {!list || !people || !config ? <Unavailable title="No pudimos cargar los gastos"/> : <>
      <section className={s.panel}>
        <h2>{TITLE[view]}</h2>
        <details className={g.filters} open={filtered}><summary>Filtros</summary>
          <form method="get" action="/gastos" className={g.filterForm}>
            <input type="hidden" name="empresa" value={ctx.organizationId}/><input type="hidden" name="vista" value={view}/>
            <Select label="Estado" name="estado" defaultValue={filters.status.length === 1 ? filters.status[0] : "todos"} options={[{id: "todos", label: t("Todos")}, ...statuses.map(x => ({id: x, label: t(STATUS_LABEL[x])}))]}/>
            {view !== "mios" && <Select label="Persona" name="persona" defaultValue={filters.person ?? ""} options={[{id: "", label: t("Todas")}, ...(view === "empresa" ? [...people.values()] : reviewees(actor, people)).map(p => ({id: p.userId, label: p.name}))]}/>}
            <Select label="Categoría" name="categoria" defaultValue={filters.category ?? ""} options={[{id: "", label: t("Todas")}, ...config.categories.map(c => ({id: c.id, label: c.name}))]}/>
            <Select label="Moneda" name="moneda" defaultValue={filters.currency ?? ""} options={[{id: "", label: t("Todas")}, ...Object.keys(CURRENCIES).map(c => ({id: c, label: c}))]}/>
            <DatePicker label="Desde" name="desde" defaultValue={filters.from ?? undefined}/>
            <DatePicker label="Hasta" name="hasta" defaultValue={filters.to ?? undefined}/>
            <div className={g.actions}><Button type="submit" variant="secondary">Aplicar filtros</Button><Button variant="ghost" href={"/gastos?empresa=" + org + "&vista=" + view}>Limpiar</Button></div>
          </form>
        </details>
        {list.rows.length ? <ul className={s.sigList}>{list.rows.map(e => <li key={e.id} className={s.sigItem} data-pending={view === "aprobar" && e.status === "SUBMITTED" ? "true" : "false"}>
          <div className={s.sigHead}>
            <Link prefetch={false} className={g.rowLink} href={"/gastos/" + e.id + "?empresa=" + org}>
              <strong translate="no">{e.concept}</strong>
              <small className={s.muted}>{view !== "mios" && <><span translate="no">{people.get(e.user_id)?.name ?? "—"}</span> · </>}<span translate="no">{category.get(e.category_id) ?? "—"}</span> · {day(e.spent_on, tag)}{list.receipts.get(e.id) ? <> · {list.receipts.get(e.id)} {list.receipts.get(e.id) === 1 ? "recibo" : "recibos"}</> : <> · sin recibo</>}</small>
            </Link>
            <span className={g.side}><span className={g.amount} translate="no">{formatMoney(e.amount_minor, e.currency, tag)}</span><StatusPill status={e.status}/></span>
          </div>
        </li>)}</ul>
          : <div className={s.empty}><p><b>{filtered ? "No hay gastos con estos filtros" : view === "aprobar" ? "No tienes gastos por aprobar" : view === "empresa" ? "Tu empresa todavía no tiene gastos enviados" : "Todavía no registras gastos"}</b></p>
              {view === "mios" && !filtered && <p>Empieza con «Nuevo gasto». Puedes guardarlo como borrador y enviarlo después.</p>}</div>}
        {(filters.page > 1 || list.more) && <nav className={g.pager} aria-label="Páginas">
          {filters.page > 1 ? <Link className={g.tab} prefetch={false} href={page(filters.page - 1)}>Anteriores</Link> : <span/>}
          {list.more && <Link className={g.tab} prefetch={false} href={page(filters.page + 1)}>Siguientes</Link>}
        </nav>}
      </section>
      {currencies.length > 0 && <section className={s.panel}><h2>Totales por moneda</h2>
        <p className={s.muted}>Incluyen todo lo que coincide con los filtros. Cada moneda va por separado: no se convierten ni se suman entre sí.</p>
        <ul className={g.totals}>{currencies.map(c => <li key={c}><b translate="no">{c}</b><dl>{list.totals.filter(x => x.currency === c).map(x => <div key={x.status}><dt>{STATUS_LABEL[x.status]} · {x.items}</dt><dd translate="no">{formatMoney(x.total_minor, c, tag)}</dd></div>)}</dl></li>)}</ul>
      </section>}
    </>}
  </main></LocalizedServer>;
}
