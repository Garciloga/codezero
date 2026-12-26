import LocalizedServer from "../../components/localization/server";
import {localeContext} from "../../../lib/localization/server";
import {LANGUAGE_TAGS} from "../../../lib/localization/shared";
import Link from "next/link";
import {notFound} from "next/navigation";
import {documentsActor} from "../../../lib/employee-documents/server";
import {signaturesOverview, type SignatureRow} from "../../../lib/employee-documents/signatures-server";
import {documentsPageContext} from "../../../lib/employee-documents/page-context";
import s from "../documentos.module.css";

export const dynamic = "force-dynamic";
const KIND = {ACKNOWLEDGE: "Acuse de recibo", SIGN: "Firma"} as const;
const fmt = (iso: string,tag="es-MX") => new Date(iso).toLocaleDateString(tag, {day: "numeric", month: "short", year: "numeric", timeZone: "America/Mexico_City"});
const fmtDay = (day: string,tag="es-MX") => new Date(day + "T12:00:00Z").toLocaleDateString(tag, {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});

/** Firmas y acuses: lo que tengo pendiente y, si soy gestión, el estado de las solicitudes de mi alcance. */
export default async function FirmasPage({searchParams}: {searchParams: Promise<{empresa?: string}>}) {
  const {locale}=await localeContext();
  const {empresa} = await searchParams;
  const ctx = await documentsPageContext(empresa);
  if (!ctx) notFound();
  const actor = await documentsActor(null, ctx.organizationId, {mutating: false});
  if ("error" in actor) notFound();
  const overview = await signaturesOverview(actor);
  const org = encodeURIComponent(ctx.organizationId);
  // Solo contamos solicitudes ya autorizadas para este actor; no ampliamos alcance ni permisos.
  const visibleRows = "error" in overview ? [] : overview.canManage ? [...overview.mine, ...overview.team] : overview.mine;
  const pendingCount = visibleRows.filter(r => r.status === "PENDING" && !r.overdue).length;
  const doneCount = visibleRows.filter(r => r.status === "COMPLETED").length;
  const overdueCount = visibleRows.filter(r => r.status === "PENDING" && r.overdue).length;
  const row = (r: SignatureRow, mine: boolean) => <li key={r.id} className={s.sigItem} data-pending={mine && r.status === "PENDING" ? "true" : "false"}>
    <div className={s.sigHead}>
      <span className={s.sigTitle}><span translate="no">{r.title}</span><small>{KIND[r.kind]} · <span translate="no">{r.fileName}</span>{mine ? " · pedido por " + r.requestedByName : " · para " + r.signerName}</small></span>
      <span>
        {r.status === "PENDING" && <span className={r.overdue ? s.pillWarn : s.pillHidden}>{r.overdue ? "Vencida" : "Pendiente"}{r.dueOn ? " · " + fmtDay(r.dueOn,LANGUAGE_TAGS[locale]) : ""}</span>}
        {r.status === "COMPLETED" && <span className={s.pillDone}>{r.kind === "SIGN" ? "Firmado" : "Recibido"}{r.completedAt ? " · " + fmt(r.completedAt,LANGUAGE_TAGS[locale]) : ""}</span>}
        {r.status === "CANCELLED" && <span className={s.pillHidden}>Cancelada</span>}
        {r.status === "DECLINED" && <span className={s.pillWarn}>Rechazada{r.declinedAt ? " · " + fmt(r.declinedAt,LANGUAGE_TAGS[locale]) : ""}</span>}
      </span>
    </div>
    {r.status === "DECLINED" && r.declineReason && <p className={s.quote}><b>Motivo del rechazo</b> <span translate="no">{r.declineReason}</span></p>}
    <div className={s.heroActions} style={{marginTop: 0}}>
      <Link className={s.btnGhost} href={(mine ? "/documentos" : "/documentos/persona/" + encodeURIComponent(r.signerId)) + "?empresa=" + org}>{mine && r.status === "PENDING" ? "Firmar o rechazar" : !mine && r.status === "DECLINED" ? "Pedir de nuevo" : "Abrir archivero"}</Link>
      {r.status === "COMPLETED" && <Link className={s.btnGhost} href={"/documentos/comprobante/" + encodeURIComponent(r.id) + "?empresa=" + org}>Comprobante</Link>}
    </div>
  </li>;
  return <LocalizedServer><main className={s.page} data-hz-clean="secciones">
    <section className={s.hero} data-hz-head>
      <p className={s.eyebrow}>GARCILOGA · ARCHIVERO</p>
      <h1>Firmas y acuses</h1>
      <p className={s.lead}>{overview && !("error" in overview) && overview.canManage
        ? (ctx.isAdmin ? "Toda la empresa." : "Tu equipo directo.") + " Quién ya firmó, quién falta y qué venció."
        : "Los documentos que tu equipo te pidió confirmar, y los que ya firmaste."}</p>
      <div className={s.heroActions}><Link className={s.ghostOnDark} href={"/documentos?empresa=" + org}>Mi archivero</Link>
        {ctx.isAdmin || ctx.isLeader ? <Link className={s.ghostOnDark} href={"/documentos/equipo?empresa=" + org}>Archiveros del equipo</Link> : null}</div>
    </section>
    {!("error" in overview) && <div className={s.stats} aria-label="Resumen de solicitudes">
      <div className={`${s.stat} ${s.statPending}`}><span className={s.statNumber}>{pendingCount}</span><span className={s.statLabel}>Pendientes</span></div>
      <div className={`${s.stat} ${s.statDone}`}><span className={s.statNumber}>{doneCount}</span><span className={s.statLabel}>Completadas</span></div>
      <div className={`${s.stat} ${s.statOverdue}`}><span className={s.statNumber}>{overdueCount}</span><span className={s.statLabel}>Vencidas</span></div>
    </div>}
    {"error" in overview
      ? <section className={s.panel} role="alert"><h2>No pudimos cargar las firmas</h2><p className={s.muted}>Inténtalo de nuevo en unos minutos. No se muestra nada incompleto.</p></section>
      : <>
          <section className={s.panel} aria-label="Mis pendientes">
            <h2>Mis documentos</h2>
            {!overview.mine.length ? <div className={s.empty}>No tienes firmas ni acuses pendientes.</div> : <ul className={s.sigList}>{overview.mine.map(r => row(r, true))}</ul>}
          </section>
          {overview.canManage && <section className={s.panel} aria-label="Solicitudes del equipo">
            <h2>Solicitudes {ctx.isAdmin ? "de la empresa" : "de tu equipo"}</h2>
            {!overview.team.length ? <div className={s.empty}>Aún no hay solicitudes. Pídelas desde el archivero de cada persona.</div> : <ul className={s.sigList}>{overview.team.map(r => row(r, false))}</ul>}
          </section>}
        </>}
  </main></LocalizedServer>;
}
