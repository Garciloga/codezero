"use client";
import LocalizedClient from "../../components/localization/client";
import {useLanguage} from "../../components/localization/provider";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {CheckCircle2, CircleDashed, RotateCcw, SkipForward} from "lucide-react";
import type {RunView, TaskView} from "../../../lib/offboarding/server";
import {AREAS, AREA_LABEL, OFFBOARDING_ERRORS, type Area} from "../../../lib/offboarding/policy";
import s from "../../documentos/documentos.module.css";
import o from "../offboarding.module.css";
import { Button, Checkbox, DatePicker, Select, TextField } from "../../ui";

const say = (code: unknown) => OFFBOARDING_ERRORS[typeof code === "string" ? code : ""] ?? "No pudimos completar la acción. Inténtalo de nuevo.";
const fmtDay = (day: string) => new Date(day + "T12:00:00Z").toLocaleDateString("es-MX", {day: "numeric", month: "short", year: "numeric", timeZone: "UTC"});

/** Tareas de una salida agrupadas por área. La persona solo marca como hechas las suyas; gestión resuelve, agrega, comparte y cierra. */
export function RunClient({org, run}: {org: string; run: RunView}) {
  const {t: translated} = useLanguage();
  const router = useRouter();
  const manage = run.mode === "MANAGE";
  const open = run.status === "OPEN";
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<{kind: "ok" | "error"; text: string} | null>(null);
  const [skipping, setSkipping] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [form, setForm] = useState({title: "", area: "HR" as Area, dueOn: run.lastDay, required: true});

  async function post(body: Record<string, unknown>, okText?: string) {
    setBusy(true); setStatus(null);
    try {
      const res = await fetch("/api/v1/offboarding/" + run.id, {method: "POST", headers: {"Content-Type": "application/json"}, body: JSON.stringify({organizationId: org, ...body})});
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setStatus({kind: "error", text: say(data.error)}); return false; }
      if (okText) setStatus({kind: "ok", text: okText});
      router.refresh();
      return true;
    } catch { setStatus({kind: "error", text: say(null)}); return false; } finally { setBusy(false); }
  }
  const resolve = (t: TaskView, to: "DONE" | "SKIPPED" | "PENDING", note?: string) => post({action: "resolve_task", taskId: t.id, to, note});
  async function skip(t: TaskView) {
    if (await resolve(t, "SKIPPED", reason)) { setSkipping(null); setReason(""); }
  }
  async function addTask() {
    if (await post({action: "add_task", title: form.title, area: form.area, dueOn: form.dueOn, required: form.required}, "Tarea agregada.")) setForm({...form, title: ""});
  }

  const groups = AREAS.map(a => ({area: a, tasks: run.tasks.filter(t => t.area === a)})).filter(g => g.tasks.length);
  return <LocalizedClient><>
    <section className={s.panel} aria-label="Avance">
      <h2>Avance</h2>
      <div className={o.bar} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={run.progress.percent} aria-label="Avance del checklist"><span style={{width: run.progress.percent + "%"}}/></div>
      <p className={s.muted}>{run.progress.done} hechas · {run.progress.skipped} omitidas · {run.progress.pending} pendientes{run.progress.requiredPending ? " (" + run.progress.requiredPending + " obligatorias)" : ""}</p>
      {run.status === "COMPLETED" && <p className={s.ok}>Salida cerrada{run.completedAt ? " el " + new Date(run.completedAt).toLocaleDateString("es-MX", {day: "numeric", month: "long", year: "numeric", timeZone: "America/Mexico_City"}) : ""}.</p>}
      {run.status === "CANCELLED" && <p className={s.muted}>Esta salida se canceló. Las tareas quedan como historial.</p>}
      {status && <p role={status.kind === "error" ? "alert" : "status"} className={status.kind === "error" ? s.bad : s.ok}>{status.text}</p>}
      {manage && open && <div className={s.heroActions} style={{marginTop: 0}}>
        {!run.subjectVisible && <Button variant="secondary" onClick={() => { if (window.confirm(translated("¿Compartir este checklist con " + run.subjectName + "? Verá solo las tareas que le tocan a ella y no podrás deshacerlo."))) post({action: "share"}, "Checklist compartido con la persona."); }} disabled={busy}>Compartir con la persona</Button>}
        <Button onClick={() => { if (window.confirm(translated("¿Cerrar esta salida? Ya no podrá editarse."))) post({action: "complete"}, "Salida cerrada."); }} disabled={busy || !run.canClose}>Cerrar salida</Button>
        <Button variant="secondary" className={s.linkBtn} onClick={() => { if (window.confirm(translated("¿Cancelar esta salida? Ya no podrá editarse."))) post({action: "cancel"}, "Salida cancelada."); }} disabled={busy}>Cancelar salida</Button>
      </div>}
      {manage && open && !run.canClose && <p className={s.muted}>Para cerrar la salida resuelve o justifica las tareas obligatorias pendientes.</p>}
    </section>

    {groups.map(g => <section key={g.area} className={s.panel + " " + o.areaGroup} aria-label={"Tareas de " + AREA_LABEL[g.area]}>
      <h3>{g.area === "EMPLOYEE" && run.mode === "SELF" ? "Tus tareas" : AREA_LABEL[g.area]}</h3>
      {g.tasks.map(t => <div key={t.id} className={o.task} data-status={t.status}>
        <span className={o.taskTitle}>
          <span>{t.status === "DONE" ? <CheckCircle2 size={16} aria-hidden="true" style={{verticalAlign: "-3px"}}/> : t.status === "SKIPPED" ? <SkipForward size={16} aria-hidden="true" style={{verticalAlign: "-3px"}}/> : <CircleDashed size={16} aria-hidden="true" style={{verticalAlign: "-3px"}}/>} {t.title}</span>
          <small>{t.description}{t.description ? " · " : ""}Para el {fmtDay(t.dueOn)}{t.required ? "" : " · opcional"}
            {t.status !== "PENDING" && t.resolvedByName ? " · " + (t.status === "DONE" ? "hecha" : "omitida") + " por " + t.resolvedByName : ""}{t.note ? " · " + t.note : ""}</small>
        </span>
        <span className={o.taskTools}>
          {t.overdue && open && <span className={s.pillWarn}>Vencida</span>}
          {t.status === "DONE" && <span className={s.pillDone}>Hecha</span>}
          {t.status === "SKIPPED" && <span className={s.pillHidden}>Omitida</span>}
          {t.canMarkDone && t.status === "PENDING" && <Button onClick={() => resolve(t, "DONE")} disabled={busy}>Marcar hecha</Button>}
          {manage && open && t.status === "PENDING" && <Button variant="secondary" onClick={() => { setSkipping(skipping === t.id ? null : t.id); setReason(""); }} disabled={busy}>Omitir</Button>}
          {manage && open && t.status !== "PENDING" && <Button onClick={() => resolve(t, "PENDING")} disabled={busy} aria-label={"Reabrir " + t.title}><RotateCcw size={16}/></Button>}
        </span>
        {skipping === t.id && <form className={o.skipForm} onSubmit={e => { e.preventDefault(); skip(t); }}>
          <TextField id={"reason-" + t.id} label="Motivo para omitir" labelHidden value={reason} maxLength={500} onChange={setReason} placeholder="¿Por qué se omite? (obligatorio)" isRequired minLength={3}/>
          <Button type="submit" disabled={busy || reason.trim().length < 3}>Omitir tarea</Button>
        </form>}
      </div>)}
    </section>)}

    {manage && open && <section className={s.panel} aria-label="Agregar tarea">
      <form className={s.sigForm} onSubmit={e => { e.preventDefault(); addTask(); }}>
        <b>Agregar una tarea</b>
        <TextField label="Qué hay que hacer" className={s.field} maxLength={160} minLength={2} value={form.title} onChange={e => setForm({...form, title: e})} isRequired />
        <div className={s.formGrid}>
          <Select label="Responsable" className={s.field} value={form.area} onChange={e => setForm({...form, area: e as Area})} options={[...AREAS.map((a) => ({ id: String(a), label: String(AREA_LABEL[a]) }))]} />
          <DatePicker label="Fecha" className={s.field} valueText={form.dueOn} onTextChange={e => setForm({...form, dueOn: e})} mark="required" />
        </div>
        <Checkbox className={s.sigConsent} isSelected={form.required} onChange={required => setForm({...form, required})}>Es obligatoria para poder cerrar la salida</Checkbox>
        <div><Button type="submit" disabled={busy || form.title.trim().length < 2}>Agregar tarea</Button></div>
      </form>
    </section>}
  </></LocalizedClient>;
}
