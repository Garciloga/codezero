"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { performanceText } from "../../../lib/perf/i18n";
import { Button, Select, TextArea, TextField } from "../../ui";
import { addEvidenceLink, checkinKeyResult, commentPlan, transitionPlan } from "../actions";
import s from "../desempeno.module.css";

function useRun() {
  const { locale } = useLanguage();
  const t = (v: string) => performanceText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, after?: () => void) => {
    if (pending) return;
    start(async () => {
      setError("");
      const r = await fn();
      if (!r.ok) { setError(r.error ?? t("No se pudo completar la acción.")); return; }
      after?.(); router.refresh();
    });
  };
  return { t, pending, run, err: error && <p role="alert" className={s.bad}>{error}</p> };
}

type Action = "submit" | "approve" | "reject" | "complete" | "cancel" | "reopen" | "archive";
const ACTIONS: Record<Action, { label: string; needsNote?: boolean; confirm?: string; variant?: "primary" | "secondary" | "ghost" | "danger" }> = {
  submit: { label: "Enviar a aprobación" },
  approve: { label: "Aprobar" },
  reject: { label: "Pedir cambios", needsNote: true, variant: "secondary" },
  complete: { label: "Marcar como cumplido", confirm: "¿Cerrar el objetivo como cumplido?" },
  cancel: { label: "Cancelar objetivo", confirm: "¿Cancelar este objetivo?", variant: "danger" },
  reopen: { label: "Reabrir", variant: "secondary" },
  archive: { label: "Archivar", variant: "ghost" },
};

/** Solo muestra las transiciones que la RPC permite para el rol y el estado actuales. */
export function availableActions(role: string | null, state: string): Action[] {
  const leader = role === "leader";
  const out: Action[] = [];
  if (state === "draft" && !leader) out.push("submit");
  if (leader && (state === "pending_approval" || state === "draft")) out.push("approve");
  if (leader && state === "pending_approval") out.push("reject");
  if (leader && (state === "active" || state === "at_risk")) out.push("complete");
  if (!["completed", "cancelled", "archived"].includes(state) && (leader || state === "draft" || state === "pending_approval")) out.push("cancel");
  if (leader && (state === "completed" || state === "cancelled")) out.push("reopen", "archive");
  return out;
}

export function PlanTransitions({ subjectId, planId, role, state }: { subjectId: string; planId: string; role: string | null; state: string }) {
  const { t, pending, run, err } = useRun();
  const [note, setNote] = useState("");
  const actions = availableActions(role, state);
  if (!actions.length) return null;
  return <div className={s.builder}>
    {(actions.includes("reject") || actions.includes("approve")) &&
      <TextField label={t("Nota para la persona (obligatoria al pedir cambios)")} value={note} onChange={setNote} maxLength={2000} />}
    <div className={s.inline}>{actions.map(a => {
      const cfg = ACTIONS[a];
      return <Button key={a} size="sm" variant={cfg.variant ?? "primary"} disabled={pending || (cfg.needsNote && note.trim().length < 3)}
        onClick={() => { if (cfg.confirm && !window.confirm(t(cfg.confirm))) return; run(() => transitionPlan(subjectId, planId, a, note), () => setNote("")); }}>{t(cfg.label)}</Button>;
    })}</div>
    {err}
  </div>;
}

export function CheckinForm({ subjectId, keyResultId, current, unit }: { subjectId: string; keyResultId: string; current: number; unit: string }) {
  const { t, pending, run, err } = useRun();
  const [value, setValue] = useState(String(current));
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  return <form className={s.inline} onSubmit={e => { e.preventDefault(); run(() => checkinKeyResult(subjectId, keyResultId, Number(value), status || null, note), () => setNote("")); }}>
    <TextField label={`${t("Avance")} (${unit})`} compact inputMode="decimal" value={value} onChange={setValue} />
    <Select label={t("Estado")} value={status} onChange={setStatus} options={[{ id: "", label: t("Automático") }, { id: "on_track", label: t("En curso") },
      { id: "at_risk", label: t("En riesgo") }, { id: "off_track", label: t("Atrasado") }, { id: "done", label: t("Logrado") }]} />
    <TextField label={t("Nota")} compact value={note} onChange={setNote} maxLength={1000} />
    <Button type="submit" size="sm" disabled={pending || !Number.isFinite(Number(value))}>{t("Registrar avance")}</Button>
    {err}
  </form>;
}

export function CommentForm({ subjectId, planId, canFeedback }: { subjectId: string; planId: string; canFeedback: boolean }) {
  const { t, pending, run, err } = useRun();
  const [body, setBody] = useState("");
  const [kind, setKind] = useState<"comment" | "feedback">("comment");
  return <form className={s.builder} onSubmit={e => { e.preventDefault(); run(() => commentPlan(subjectId, planId, body, kind), () => setBody("")); }}>
    <TextArea label={t("Comentario")} value={body} onChange={setBody} maxLength={2000} rows={2} />
    <div className={s.inline}>
      {canFeedback && <Select label={t("Tipo")} value={kind} onChange={v => setKind(v as "comment" | "feedback")}
        options={[{ id: "comment", label: t("Comentario") }, { id: "feedback", label: t("Retroalimentación del líder") }]} />}
      <Button type="submit" size="sm" disabled={pending || !body.trim()}>{t("Publicar")}</Button>
    </div>
    {err}
  </form>;
}

export function EvidenceForm({ subjectId, planId, keyResults }: { subjectId: string; planId: string; keyResults: { id: string; label: string }[] }) {
  const { t, pending, run, err } = useRun();
  const [mode, setMode] = useState("link");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [kr, setKr] = useState("");
  const [file, setFile] = useState<File | null>(null);
  return <form className={s.builder} onSubmit={e => {
    e.preventDefault();
    if (mode === "link") { run(() => addEvidenceLink(subjectId, planId, title, url, kr || null), () => { setTitle(""); setUrl(""); }); return; }
    if (!file) return;
    run(async () => {
      const fd = new FormData();
      fd.set("file", file); fd.set("planId", planId); fd.set("title", title); if (kr) fd.set("keyResultId", kr);
      const r = await fetch("/api/perf/evidence", { method: "POST", body: fd });
      if (r.ok) return { ok: true };
      const j = await r.json().catch(() => ({}));
      return { ok: false, error: j.error === "FILE_NOT_ALLOWED" ? t("Formato no permitido o archivo mayor a 10 MB.") : t("No se pudo subir el archivo.") };
    }, () => { setTitle(""); setFile(null); });
  }}>
    <div className={s.inline}>
      <Select label={t("Tipo de evidencia")} value={mode} onChange={setMode} options={[{ id: "link", label: t("Enlace") }, { id: "file", label: t("Archivo") }]} />
      <TextField label={t("Título")} value={title} onChange={setTitle} maxLength={160} />
      <Select label={t("Resultado clave")} value={kr} onChange={setKr} options={[{ id: "", label: t("Todo el objetivo") }, ...keyResults]} />
    </div>
    {mode === "link"
      ? <TextField label={t("Enlace (https)")} value={url} onChange={setUrl} maxLength={2000} type="url" />
      : <label className={s.label}>{t("Archivo (PDF, imagen u Office, máximo 10 MB)")}
          <input type="file" accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx,.pptx" onChange={e => setFile(e.target.files?.[0] ?? null)} /></label>}
    <Button type="submit" size="sm" disabled={pending || title.trim().length < 2 || (mode === "link" ? !url : !file)}>{t("Agregar evidencia")}</Button>
    {err}
  </form>;
}
