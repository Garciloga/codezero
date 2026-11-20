"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../components/localization/provider";
import { peopleText } from "../../lib/people-intelligence/i18n";
import { createScreeningCase } from "./actions";
import s from "../desempeno/desempeno.module.css";

export function NewCaseForm({ organizationId }: { organizationId: string }) {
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
      const f = new FormData(e.currentTarget); const form = e.currentTarget;
      start(async () => {
        setError(""); setLink(""); setCopied(false);
        const r = await createScreeningCase({ organizationId, name: String(f.get("name") ?? ""), email: String(f.get("email") ?? ""), role: String(f.get("role") ?? "") });
        if (!r.ok) { setError(t(r.error)); return; }
        setLink(`${window.location.origin}/consentimiento/${r.data.token}`);
        form.reset(); router.refresh();
      });
    }}>
      <label className={s.label}>{t("Nombre de la persona candidata")}<input className={s.input} name="name" required minLength={2} maxLength={160} autoComplete="off" /></label>
      <label className={s.label}>{t("Correo")}<input className={s.input} name="email" type="email" required maxLength={254} autoComplete="off" /></label>
      <label className={s.label}>{t("Puesto")}<input className={s.input} name="role" required minLength={2} maxLength={160} /></label>
      <div className={s.actions}><button type="submit" className={s.btn} disabled={pending}>{pending ? t("Creando…") : t("Crear caso")}</button></div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {link && (
        <div className={s.callout} role="status">
          <p><strong>{t("Enlace de consentimiento (válido 14 días).")}</strong> {t("Cópialo ahora y envíalo tú a la persona candidata: por seguridad no se vuelve a mostrar. No pidas documentos por correo.")}</p>
          <p className={s.num} style={{ wordBreak: "break-all" }}>{link}</p>
          <button type="button" className={s.btnGhost} onClick={async () => { try { await navigator.clipboard.writeText(link); setCopied(true); } catch { setCopied(false); } }}>{copied ? t("Copiado") : t("Copiar enlace")}</button>
        </div>
      )}
    </form>
  );
}
