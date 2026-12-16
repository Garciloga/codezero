"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { st } from "../../../lib/screening/i18n";
import { SCREENING_MESSAGES } from "../../../lib/screening/errors";
import { CHECK_LABEL } from "../../../lib/screening/labels";
import s from "../../desempeno/desempeno.module.css";
import { Button } from "../../ui";

/** Mobile-first document upload for candidates (camera or files). */
export function CandidateUpload({ token, checkTypes }: { token: string; checkTypes: string[] }) {
  const { locale } = useLanguage();
  const t = (v: string) => st(locale, v);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [check, setCheck] = useState(checkTypes[0] ?? "");
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  if (!checkTypes.length) return null;
  return (
    <div className={s.cycleForm}>
      <label className={s.label}>{t("¿Para qué verificación es el documento?")}
        <select className={s.input} value={check} onChange={e => setCheck(e.target.value)}>
          {checkTypes.map(c => <option key={c} value={c}>{t(CHECK_LABEL[c] ?? c)}</option>)}
        </select>
      </label>
      <input ref={input} className={s.sr} type="file" accept="application/pdf,image/png,image/jpeg,image/webp" aria-label={t("Subir documento")}
        onChange={e => {
          const file = e.currentTarget.files?.[0]; e.currentTarget.value = "";
          if (!file || pending) return;
          start(async () => {
            setMsg(null);
            const body = new FormData(); body.set("token", token); body.set("checkType", check); body.set("file", file);
            const res = await fetch("/api/screening/candidate-evidence", { method: "POST", body });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) { setMsg({ ok: false, text: t(SCREENING_MESSAGES[out.error] ?? "No se pudo guardar el archivo. Intenta de nuevo.") }); return; }
            setMsg({ ok: true, text: t("Documento recibido. El equipo investigador lo revisará.") });
            router.refresh();
          });
        }} />
      <Button disabled={pending} onClick={() => input.current?.click()}>{pending ? t("Subiendo…") : t("Subir documento (PDF o foto)")}</Button>
      {msg && <p role={msg.ok ? "status" : "alert"} className={msg.ok ? s.okText : s.danger}>{msg.text}</p>}
    </div>
  );
}
