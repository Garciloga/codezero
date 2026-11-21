"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { redactScreeningCase } from "../actions";
import s from "../../desempeno/desempeno.module.css";

export function RedactButton({ caseId }: { caseId: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div>
      <button type="button" className={s.btnGhost} disabled={pending} onClick={() => {
        if (pending || !window.confirm(t("¿Suprimir los datos personales y las evidencias de este caso? No se puede deshacer; la bitácora conserva qué ocurrió."))) return;
        start(async () => {
          setError("");
          const r = await redactScreeningCase(caseId);
          if (!r.ok) { setError(t(r.error)); return; }
          router.refresh();
        });
      }}>{pending ? t("Suprimiendo…") : t("Suprimir datos personales")}</button>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </div>
  );
}
