"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { createGuestInvitation } from "./actions";
import s from "../desempeno.module.css";
import { Button } from "../../ui";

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
      <label className={s.label}>{t("Persona evaluada")}
        <select className={s.input} name="subject" required defaultValue="">
          <option value="" disabled>{t("Selecciona")}</option>
          {members.map(m => <option key={m.id} value={m.id}>{m.label}</option>)}
        </select>
      </label>
      <label className={s.label}>{t("Correo de la persona invitada")}
        <input className={s.input} name="email" type="email" required maxLength={254} autoComplete="off" />
      </label>
      <label className={s.label}>{t("Relación")}
        <select className={s.input} name="type" defaultValue="client">
          <option value="client">{t("Cliente")}</option>
          <option value="vendor">{t("Proveedor")}</option>
          <option value="consultant">{t("Consultor")}</option>
          <option value="partner">{t("Socio")}</option>
          <option value="other">{t("Otro")}</option>
        </select>
      </label>
      <label className={s.label}>{t("Vigencia (días)")}
        <input className={s.input} name="days" type="number" min={1} max={14} defaultValue={7} required />
      </label>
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
