"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { startReview } from "./actions";
import type { ReviewKind } from "../../lib/perf/types";

export function StartReviewButton({ cycleId, subjectId, kind }: { cycleId: string; subjectId: string; kind: ReviewKind }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await startReview(cycleId, subjectId, kind);
            if (!r.ok) return setError(r.error);
            router.push(`/desempeno/evaluacion/${r.data.reviewId}`);
          })
        }
        className="rounded-lg bg-indigo-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
      >
        {pending ? "Preparando…" : "Iniciar evaluación"}
      </button>
      {error && <span className="mt-1 text-xs text-rose-600">{error}</span>}
    </span>
  );
}
