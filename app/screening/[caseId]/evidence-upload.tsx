"use client";
import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { st as peopleText } from "../../../lib/screening/i18n";
import s from "../../desempeno/desempeno.module.css";
import { Button } from "../../ui";

const ERR: Record<string, string> = {
  SCREENING_INVALID_EVIDENCE: "Sube un PDF o una imagen (PNG, JPG o WEBP) de hasta 10 MB.",
  SCREENING_CONSENT_REQUIRED: "Se necesita el consentimiento vigente de la persona candidata.",
  SCREENING_EVIDENCE_LIMIT: "El caso alcanzó el máximo de archivos.",
  SCREENING_UPLOAD_FAILED: "No se pudo guardar el archivo. Intenta de nuevo.",
  SCREENING_FILE_SIGNATURE_MISMATCH: "El contenido del archivo no coincide con su tipo. Vuelve a exportarlo como PDF o imagen.",
  SCREENING_FILE_ACTIVE_CONTENT: "El PDF contiene contenido activo (scripts o adjuntos) y fue bloqueado por seguridad.",
  SCREENING_DUPLICATE_FILE: "Ese archivo ya fue cargado en este expediente.",
  SCREENING_FORBIDDEN: "No tienes permiso para esta acción.",
};

export function EvidenceUpload({ caseId, checkType, docType }: { caseId: string; checkType: string; docType?: string }) {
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
            const body = new FormData(); body.set("caseId", caseId); body.set("checkType", checkType); body.set("file", file); if (docType) body.set("docType", docType);
            const res = await fetch("/api/screening/evidence", { method: "POST", body });
            const out = await res.json().catch(() => ({}));
            if (!res.ok) { setError(t(ERR[out.error] ?? "No se pudo completar la acción.")); return; }
            if (out.duplicateOf) setError(t("Aviso: este archivo es idéntico a otro ya cargado en el expediente."));
            router.refresh();
          });
        }} />
      <Button variant="secondary" disabled={pending} onClick={() => { if (!pending) input.current?.click(); }}>
        {pending ? t("Subiendo…") : t("Subir evidencia")}
      </Button>
      {error && <span role="alert" className={s.danger}> {error}</span>}
    </span>
  );
}
