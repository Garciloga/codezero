"use client";
import { useLanguage } from "../components/localization/provider";
import { performanceText } from "../../lib/perf/i18n";


import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startReview } from "./actions";
import type { ReviewKind } from "../../lib/perf/types";
import s from "./desempeno.module.css";

export function StartReviewButton({ cycleId, subjectId, kind, variant = "primary" }: { cycleId: string; subjectId: string; kind: ReviewKind; variant?: "primary" | "ghost" }) {
  const {locale}=useLanguage();
  const t=(value:string)=>performanceText(locale,value);
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 4 }}>
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await startReview(cycleId, subjectId, kind);
            if (!r.ok) return setError(r.error);
            router.push(`/desempeno/evaluacion/${r.data.reviewId}`);
          })
        }
        className={variant === "ghost" ? s.btnGhost : s.btn}
      >
        {pending ? "Preparando…" : "Iniciar evaluación"}
      </button>
      {error && <span role="alert" className={s.bad} style={{ fontSize: ".78rem" }}>{error}</span>}
    </span>
  );
}
