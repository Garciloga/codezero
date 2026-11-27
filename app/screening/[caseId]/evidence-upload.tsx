"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import s from "../../desempeno/desempeno.module.css";
import { Button } from "../../ui";

const ERR: Record<string, string> = {
  SCREENING_INVALID_EVIDENCE: "Sube un PDF o una imagen (PNG, JPG o WEBP) de hasta 10 MB.",
  SCREENING_CONSENT_REQUIRED: "Se necesita el consentimiento vigente de la persona candidata.",
  SCREENING_EVIDENCE_LIMIT: "El caso alcanzó el máximo de archivos.",
  SCREENING_UPLOAD_FAILED: "No se pudo guardar el archivo. Intenta de nuevo.",
};

export function EvidenceUpload({ caseId, checkType }: { caseId: string; checkType: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <span>
      <input ref={input} className={s.sr} type="file" accept="application/pdf,image/png,image/jpeg,image/webp"
        aria-label={t("Subir evidencia")} onChange={e => {
          const file = e.currentTarget.files?.[0]; e.currentTarget.value = "";
          if (!file || pending) return;
          start(async () => {
            setError("");
            const body = new FormData(); body.set("caseId", caseId); body.set("checkType", checkType); body.set("file", file);
            const res = await fetch("/api/screening/evidence", { method: "POST", body });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) { setError(t(ERR[out.error] ?? "No se pudo completar la acción.")); return; }
            router.refresh();
          });
        }} />
      <Button variant="secondary" disabled={pending} onClick={() => { if (!pending) input.current?.click(); }}>
        {pending ? t("Subiendo…") : t("Subir evidencia")}
      </Button>
      {error && <span role="alert" className={s.bad}> {error}</span>}
    </span>
  );
}
