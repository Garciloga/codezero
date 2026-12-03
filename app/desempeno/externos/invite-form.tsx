"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { createGuestInvitation } from "./actions";
import s from "../desempeno.module.css";
import { Button, Select, TextField } from "../../ui";

export function GuestInviteForm({ cycleId, members }: { cycleId: string; members: { id: string; label: string }[] }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  return (
    <form className={s.cycleForm} onSubmit={e => {
      e.preventDefault();
      if (pending) return;
      const f = new FormData(e.currentTarget);
      const form = e.currentTarget;
      start(async () => {
        setError(""); setLink(""); setCopied(false);
        const r = await createGuestInvitation({
          cycleId, subjectId: String(f.get("subject") ?? ""), email: String(f.get("email") ?? ""),
          guestType: String(f.get("type") ?? "other"), validDays: Number(f.get("days") ?? 7),
        });
        if (!r.ok) { setError(t(r.error)); return; }
        setLink(`${window.location.origin}/retro/${r.data.token}`);
        form.reset();
        router.refresh();
      });
    }}>
      <Select label={t("Persona evaluada")} className={s.label} name="subject" mark="required" defaultValue="" options={[{ id: String(""), label: t("Selecciona"), disabled: true }, ...members.map((m) => ({ id: String(m.id), label: m.label }))]} />
      <TextField label={t("Correo de la persona invitada")} className={s.label} name="email" maxLength={254} isRequired type="email" />
      <Select label={t("Relación")} className={s.label} name="type" defaultValue="client" options={[{ id: String("client"), label: t("Cliente") }, { id: String("vendor"), label: t("Proveedor") }, { id: String("consultant"), label: t("Consultor") }, { id: String("partner"), label: t("Socio") }, { id: String("other"), label: t("Otro") }]} />
      <TextField label={t("Vigencia (días)")} className={s.label} name="days" defaultValue={String(7)} isRequired inputMode="numeric" />
      <div className={s.actions}>
        <Button type="submit" disabled={pending}>{pending ? t("Creando…") : t("Crear invitación")}</Button>
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {link && (
        <div className={s.callout} role="status">
          <p><strong>{t("Enlace de un solo uso.")}</strong> {t("Cópialo ahora y envíalo tú a la persona invitada: por seguridad no se vuelve a mostrar ni se guarda.")}</p>
          <p className={s.num} style={{ wordBreak: "break-all" }}>{link}</p>
          <Button variant="secondary" onClick={async () => {
            try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); }
          }}>{copied ? t("Copiado") : t("Copiar enlace")}</Button>
        </div>
      )}
    </form>
  );
}
