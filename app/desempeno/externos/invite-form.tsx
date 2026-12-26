"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { createGuestInvitation, createGuestInvitationsBulk } from "./actions";
import s from "../desempeno.module.css";
import { Button, Segmented, Select, TextArea, TextField } from "../../ui";

type Opt = { id: string; label: string };

export function GuestInviteForm({ cycleId, members, forms }: { cycleId: string; members: Opt[]; forms: Opt[] }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [mode, setMode] = useState("single");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [links, setLinks] = useState<{ email: string; link: string }[]>([]);
  const [copied, setCopied] = useState("");

  return (
    <form className={s.cycleForm} onSubmit={e => {
      e.preventDefault();
      if (pending) return;
      const f = new FormData(e.currentTarget);
      const form = e.currentTarget;
      const base = { cycleId, subjectId: String(f.get("subject") ?? ""), guestType: String(f.get("type") ?? "other"),
        validDays: Number(f.get("days") ?? 7), formId: String(f.get("form") ?? "") || null };
      start(async () => {
        setError(""); setNotice(""); setLinks([]); setCopied("");
        if (mode === "single") {
          const email = String(f.get("email") ?? "");
          const r = await createGuestInvitation({ ...base, email });
          if (!r.ok) { setError(t(r.error)); return; }
          if (r.data.emailed) setNotice(t("Invitación enviada por correo."));
          else if (r.data.token) setLinks([{ email, link: `${window.location.origin}/retro/${r.data.token}` }]);
        } else {
          const r = await createGuestInvitationsBulk({ ...base, emails: String(f.get("emails") ?? "") });
          if (!r.ok) { setError(t(r.error)); return; }
          setNotice(`${r.data.sent} ${t("invitaciones enviadas por correo")}${r.data.failed.length ? ` · ${r.data.failed.length} ${t("con error")}: ${r.data.failed.map(x => `${x.email} (${t(x.error)})`).join(", ")}` : ""}`);
          setLinks(r.data.manualLinks.map(x => ({ email: x.email, link: window.location.origin + x.link })));
        }
        form.reset();
        router.refresh();
      });
    }}>
      <div style={{ gridColumn: "1/-1" }}>
        <Segmented label={t("Tipo de envío")} value={mode} onChange={setMode} options={[{ id: "single", label: t("Individual") }, { id: "bulk", label: t("Masiva") }]} />
      </div>
      <Select label={t("Persona evaluada")} className={s.label} name="subject" mark="required" defaultValue="" options={[{ id: "", label: t("Selecciona"), disabled: true }, ...members]} />
      {mode === "single"
        ? <TextField label={t("Correo de la persona invitada")} className={s.label} name="email" maxLength={254} isRequired type="email" />
        : <TextArea label={t("Correos (uno por línea, máximo 100)")} className={s.label} name="emails" rows={4} maxLength={26000} />}
      <Select label={t("Relación")} className={s.label} name="type" defaultValue="client" options={[{ id: "client", label: t("Cliente") }, { id: "vendor", label: t("Proveedor") }, { id: "consultant", label: t("Consultor") }, { id: "partner", label: t("Socio") }, { id: "other", label: t("Otro") }]} />
      <Select label={t("Formulario")} className={s.label} name="form" defaultValue="" options={[{ id: "", label: t("Formulario estándar (4 preguntas)") }, ...forms]} />
      <TextField label={t("Vigencia (días)")} className={s.label} name="days" defaultValue={String(7)} isRequired inputMode="numeric" />
      <div className={s.actions}>
        <Button type="submit" disabled={pending}>{pending ? t("Enviando…") : mode === "single" ? t("Enviar invitación") : t("Enviar invitaciones")}</Button>
      </div>
      {error && <p role="alert" className={s.bad}>{error}</p>}
      {notice && <p role="status" className={s.okText}>{notice}</p>}
      {links.length > 0 && (
        <div className={s.callout} role="status">
          <p><strong>{t("Enlace de un solo uso.")}</strong> {t("El correo no está configurado: copia el enlace y envíalo tú. Por seguridad no se vuelve a mostrar.")}</p>
          {links.map(l => <div key={l.link}>
            <p className={s.num} style={{ wordBreak: "break-all" }}>{l.email}: {l.link}</p>
            <Button variant="secondary" onClick={async () => {
              try { await navigator.clipboard.writeText(l.link); setCopied(l.link); } catch { setCopied(""); }
            }}>{copied === l.link ? t("Copiado") : t("Copiar enlace")}</Button>
          </div>)}
        </div>
      )}
    </form>
  );
}
