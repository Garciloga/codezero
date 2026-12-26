"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../../components/localization/provider";
import { performanceText } from "../../../../lib/perf/i18n";
import { Button, MultiSelect, Select } from "../../../ui";
import { addParticipants, assignReviewer, autoAssign, publishCycle, removeParticipant, setCycleState, unassign, withdrawParticipant } from "../actions";
import s from "../../desempeno.module.css";

type Opt = { id: string; label: string };
function useAct() {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, okText?: string, confirmText?: string) => {
    if (confirmText && !window.confirm(t(confirmText))) return;
    start(async () => {
      setMsg(null);
      const r = await fn();
      if (!r.ok) { setMsg({ ok: false, text: r.error ?? t("No se pudo completar la acción.") }); return; }
      if (okText) setMsg({ ok: true, text: okText });
      router.refresh();
    });
  };
  const note = msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? s.okText : s.bad}>{msg.text}</p>;
  return { t, pending, run, note };
}

export function CycleStateActions({ cycleId, state }: { cycleId: string; state: string }) {
  const { t, pending, run, note } = useAct();
  return <div className={s.inline}>
    {state === "draft" && <>
      <Button disabled={pending} onClick={() => run(async () => publishCycle(cycleId), t("Ciclo publicado. Se notificó a los evaluadores."),
        "Al publicar se congelan participantes, puestos y líderes; en 360° se consume un ciclo contratado. ¿Continuar?")}>{t("Publicar ciclo")}</Button>
      <Button variant="danger" disabled={pending} onClick={() => run(async () => setCycleState(cycleId, "deleted"), undefined, "¿Eliminar este borrador?")}>{t("Eliminar borrador")}</Button>
    </>}
    {state === "open" && <Button variant="secondary" disabled={pending} onClick={() => run(async () => setCycleState(cycleId, "closed"), t("Ciclo cerrado."),
      "Cerrar impide nuevas respuestas y revoca invitaciones externas pendientes. Los resultados 360° se revelan al cerrar. ¿Continuar?")}>{t("Cerrar ciclo")}</Button>}
    {state === "closed" && <>
      <Button variant="secondary" disabled={pending} onClick={() => run(async () => setCycleState(cycleId, "open"))}>{t("Reabrir")}</Button>
      <Button variant="ghost" disabled={pending} onClick={() => run(async () => setCycleState(cycleId, "archived"), undefined, "El ciclo archivado queda solo para consulta. ¿Continuar?")}>{t("Archivar")}</Button>
    </>}
    {note}
  </div>;
}

export function ParticipantAdder({ cycleId, members, teams, departments, positions }: {
  cycleId: string; members: Opt[]; teams: Opt[]; departments: Opt[]; positions: Opt[];
}) {
  const { t, pending, run, note } = useAct();
  const [scope, setScope] = useState<"users" | "team" | "department" | "position" | "all">("team");
  const [ids, setIds] = useState<string[]>([]);
  const options = scope === "users" ? members : scope === "team" ? teams : scope === "department" ? departments : scope === "position" ? positions : [];
  return <div className={s.builder}>
    <div className={s.inline}>
      <Select label={t("Seleccionar por")} value={scope} onChange={v => { setScope(v as typeof scope); setIds([]); }} options={[
        { id: "team", label: t("Equipo") }, { id: "department", label: t("Departamento") }, { id: "position", label: t("Puesto") },
        { id: "users", label: t("Colaboradores individuales") }, { id: "all", label: t("Toda la organización") }]} />
      {scope !== "all" && <MultiSelect label={t("Elementos")} options={options} value={ids} onChange={setIds} placeholder={t("Buscar...")} />}
    </div>
    <Button disabled={pending || (scope !== "all" && !ids.length)} onClick={() => run(async () => {
      const r = await addParticipants(cycleId, scope, ids);
      return r.ok ? { ok: true } : r;
    }, t("Participantes agregados."))}>{t("Agregar participantes")}</Button>
    {note}
  </div>;
}

export function ParticipantRowAction({ cycleId, subjectId, state }: { cycleId: string; subjectId: string; state: string }) {
  const { t, pending, run, note } = useAct();
  const [reason, setReason] = useState<"departure" | "position_change" | "excluded" | "other">("departure");
  if (state === "draft") return <div><Button size="sm" variant="ghost" disabled={pending} onClick={() => run(async () => removeParticipant(cycleId, subjectId))}>{t("Quitar")}</Button>{note}</div>;
  if (state !== "open") return null;
  return <div className={s.inline}>
    <Select label={t("Motivo de baja")} labelHidden value={reason} onChange={v => setReason(v as typeof reason)} options={[
      { id: "departure", label: t("Baja de la empresa") }, { id: "position_change", label: t("Cambio de puesto") },
      { id: "excluded", label: t("Excluido del ciclo") }, { id: "other", label: t("Otro") }]} />
    <Button size="sm" variant="ghost" disabled={pending} onClick={() => run(async () => withdrawParticipant(cycleId, subjectId, reason), undefined,
      "Se cancelan sus evaluaciones pendientes; las enviadas se conservan como historial. ¿Continuar?")}>{t("Dar de baja del ciclo")}</Button>
    {note}
  </div>;
}

export function AutoAssignButton({ cycleId }: { cycleId: string }) {
  const { t, pending, run, note } = useAct();
  const [info, setInfo] = useState("");
  return <div>
    <Button variant="secondary" disabled={pending} onClick={() => run(async () => {
      const r = await autoAssign(cycleId);
      if (r.ok) setInfo(`${r.data.created} ${t("asignaciones nuevas")} · ${r.data.withoutLeader} ${t("sin líder asignado")}`);
      return r;
    })}>{t("Generar asignaciones según la modalidad")}</Button>
    {info && <p className={s.muted} role="status">{info}</p>}{note}
  </div>;
}

export function AssignForm({ cycleId, members, subjects, kinds }: { cycleId: string; members: Opt[]; subjects: Opt[]; kinds: Opt[] }) {
  const { t, pending, run, note } = useAct();
  const [reviewer, setReviewer] = useState("");
  const [kind, setKind] = useState(kinds[0]?.id ?? "manager");
  const [targets, setTargets] = useState<string[]>([]);
  return <div className={s.builder}>
    <div className={s.inline}>
      <Select label={t("Evaluador")} value={reviewer} onChange={setReviewer} options={members} placeholder={t("Elegir persona")} />
      <Select label={t("Tipo")} value={kind} onChange={setKind} options={kinds} />
      <MultiSelect label={t("Evaluados")} options={subjects} value={targets} onChange={setTargets} placeholder={t("Uno o varios")} />
    </div>
    <Button disabled={pending || !reviewer || !targets.length} onClick={() => run(async () => {
      const r = await assignReviewer(cycleId, targets, reviewer, kind as "manager" | "peer" | "direct_report");
      return r.ok ? { ok: true } : r;
    }, t("Evaluador asignado."))}>{t("Asignar evaluador")}</Button>
    {note}
  </div>;
}

export function UnassignButton({ cycleId, assignmentId }: { cycleId: string; assignmentId: string }) {
  const { t, pending, run, note } = useAct();
  return <span><Button size="sm" variant="ghost" disabled={pending} onClick={() => run(async () => unassign(cycleId, assignmentId))}>{t("Cancelar")}</Button>{note}</span>;
}
