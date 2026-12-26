import LocalizedServer from "../components/localization/server";
import {ACTION_LABEL, STATUS_LABEL, type SpendStatus} from "../../lib/expenses/policy";
import s from "../documentos/documentos.module.css";
import g from "./gastos.module.css";

/** Piezas de servidor compartidas por Gastos y Viajes. */
const PILL: Record<SpendStatus, string> = {DRAFT: s.pillHidden, SUBMITTED: s.pillLock, RETURNED: s.pillWarn, APPROVED: s.pillDone, REJECTED: s.pillWarn, CANCELLED: s.pillHidden};
export const StatusPill = ({status}: {status: SpendStatus}) => <span className={PILL[status]}>{STATUS_LABEL[status]}</span>;
export const day = (iso: string, tag: string) => new Date(iso + "T12:00:00Z").toLocaleDateString(tag, {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});
export const moment = (iso: string, tag: string) => new Date(iso).toLocaleString(tag, {day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Mexico_City"});

export function History({items, tag}: {items: {id: number; action: string; actor: string; reason: string | null; at: string}[]; tag: string}) {
  return <LocalizedServer><section className={s.panel}><h2>Historial</h2>
    <ol className={g.history}>{items.map(h => <li key={h.id}>
      <b>{ACTION_LABEL[h.action] ?? h.action}</b><small className={s.muted}><span translate="no">{h.actor}</span> · {moment(h.at, tag)}</small>
      {h.reason && <p translate="no">{h.reason}</p>}
    </li>)}</ol>
  </section></LocalizedServer>;
}
export function Unavailable({title}: {title: string}) {
  return <LocalizedServer><section className={s.panel} role="alert"><h2>{title}</h2><p className={s.muted}>Inténtalo de nuevo en unos minutos. No se muestra nada incompleto.</p></section></LocalizedServer>;
}
