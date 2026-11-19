"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { useLanguage } from "../../components/localization/provider";
import { peopleText } from "../../../lib/people-intelligence/i18n";
import { finalizeScreeningCase } from "../actions";
import s from "../../desempeno/desempeno.module.css";

export function FinalizeButton({ caseId }: { caseId: string }) {
  const { locale } = useLanguage();
  const t = (v: string) => peopleText(locale, v);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState("");
  return (
    <div>
      <button type="button" className={s.btn} disabled={pending} onClick={() => {
        if (pending || !window.confirm(t("¿Cerrar la revisión? Ya no podrás modificar los controles."))) return;
        start(async () => {
          setError("");
          const r = await finalizeScreeningCase(caseId);
          if (!r.ok) { setError(t(r.error)); return; }
          router.refresh();
        });
      }}>{pending ? t("Cerrando…") : t("Cerrar revisión")}</button>
      {error && <p role="alert" className={s.bad}>{error}</p>}
    </div>
  );
}
