"use client";
import { useLanguage } from "../components/localization/provider";
import { performanceText } from "../../lib/perf/i18n";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { setReviewCycleState } from "./actions";
import s from "./desempeno.module.css";

export function CycleStatusButton({ cycleId, state }: { cycleId: string; state: string }) {
  const {locale}=useLanguage();
  const t=(value:string)=>performanceText(locale,value);
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, start] = useTransition();
  if (state !== "open" && state !== "closed") return null;
  const next = state === "open" ? "closed" : "open";
  return <div>
    <button type="button" className={s.btnGhost} disabled={pending}
      onClick={() => {
        if (next === "closed" && !window.confirm("Cerrar el ciclo impedirá guardar nuevas evaluaciones. ¿Continuar?")) return;
        start(async () => {
          setError("");
          const result = await setReviewCycleState(cycleId, next);
          if (!result.ok) {setError(result.error);return;}
          router.refresh();
        });
      }}>{pending ? "Actualizando..." : next === "closed" ? "Cerrar período" : "Reabrir período"}</button>
    {error && <p role="alert" className={s.bad}>{error}</p>}
  </div>;
}
