"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { openAdhocExternal, renewGuestInvitation, saveGuestForm } from "./actions";
import s from "../desempeno.module.css";
import { Button, Select, TextField } from "../../ui";

function useT() { const { locale } = useLanguage(); return (v: string) => peopleText(locale, v); }

export function RenewInvitationButton({ invitationId }: { invitationId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return <span>
    <Button variant="ghost" size="sm" disabled={pending} onClick={() => { if (pending) return; start(async () => {
      setMsg("");
      const r = await renewGuestInvitation(invitationId, 7);
      if (!r.ok) { setMsg(t(r.error)); return; }
      setMsg(r.data.emailed ? t("Reenviada con un enlace nuevo.") : `${t("Enlace nuevo")}: ${window.location.origin}/retro/${r.data.token}`);
      router.refresh();
    }); }}>{pending ? t("Renovando…") : t("Renovar y reenviar")}</Button>
    {msg && <span role="status" className={s.muted} style={{ wordBreak: "break-all" }}> {msg}</span>}
  </span>;
}

export function AdhocExternalForm({ organizationId, members }: { organizationId: string; members: { id: string; label: string }[] }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return <form className={s.cycleForm} onSubmit={e => {
    e.preventDefault();
    if (pending) return;
    const f = new FormData(e.currentTarget);
    start(async () => {
      setError("");
      const r = await openAdhocExternal({ organizationId, subjectId: String(f.get("subject") ?? ""), name: String(f.get("name") ?? ""), days: Number(f.get("days") ?? 14) });
      if (!r.ok) { setError(t(r.error)); return; }
      router.push(`/desempeno/externos?empresa=${organizationId}&ciclo=${r.data.cycleId}`);
      router.refresh();
    });
  }}>
    <Select label={t("Persona evaluada")} name="subject" mark="required" defaultValue="" options={[{ id: "", label: t("Selecciona"), disabled: true }, ...members]} />
    <TextField label={t("Motivo o proyecto")} name="name" isRequired minLength={2} maxLength={120} placeholder={t("Cierre de proyecto con cliente")} />
    <TextField label={t("Días abiertos")} name="days" defaultValue="14" inputMode="numeric" isRequired />
    <div className={s.actions}><Button type="submit" disabled={pending}>{pending ? t("Abriendo…") : t("Abrir evaluación esporádica")}</Button></div>
    {error && <p role="alert" className={s.bad}>{error}</p>}
  </form>;
}

export function GuestFormEditor({ organizationId }: { organizationId: string }) {
  const t = useT();
  const router = useRouter();
  const [pending, start] = useTransition();
  const [qs, setQs] = useState<string[]>(["", "", ""]);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  return <form className={s.builder} onSubmit={e => {
    e.preventDefault();
    if (pending) return;
    start(async () => {
      setError("");
      const r = await saveGuestForm({ organizationId, name, questions: qs });
      if (!r.ok) { setError(t(r.error)); return; }
      setQs(["", "", ""]); setName("");
      router.refresh();
    });
  }}>
    <TextField label={t("Nombre del formulario")} value={name} onChange={setName} isRequired maxLength={120} />
    {qs.map((q, i) => <TextField key={i} label={`${t("Pregunta")} ${i + 1}`} value={q} maxLength={160}
      onChange={v => setQs(x => x.map((y, j) => j === i ? v : y))} />)}
    <div className={s.inline}>
      {qs.length < 8 && <Button variant="ghost" onClick={() => setQs(x => [...x, ""])}>{t("Agregar pregunta")}</Button>}
      <Button type="submit" disabled={pending}>{pending ? t("Guardando…") : t("Guardar formulario")}</Button>
    </div>
    {error && <p role="alert" className={s.bad}>{error}</p>}
  </form>;
}
