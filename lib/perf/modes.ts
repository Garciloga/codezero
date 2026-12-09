/** Modalidades de evaluación y ponderaciones. Espejo de codezero_private.perf_mode_allows / perf_validate_weights. */
export const REVIEW_MODES = ["90", "180", "360"] as const;
export type ReviewMode = (typeof REVIEW_MODES)[number];
export type WeightKey = "self" | "manager" | "peer" | "direct_report" | "external";
export type CycleWeights = Record<WeightKey, number>;

export const MODE_KINDS: Record<ReviewMode, readonly WeightKey[]> = {
  "90": ["manager"],
  "180": ["self", "manager"],
  "360": ["self", "manager", "peer", "direct_report", "external"],
};

export const MODE_COPY: Record<ReviewMode, { title: string; summary: string }> = {
  "90": { title: "90°", summary: "Evaluación del líder directo." },
  "180": { title: "180°", summary: "Autoevaluación y evaluación del líder." },
  "360": { title: "360°", summary: "Autoevaluación, líder, compañeros y colaboradores; participación externa opcional." },
};

export const DEFAULT_WEIGHTS: Record<ReviewMode, CycleWeights> = {
  "90": { self: 0, manager: 100, peer: 0, direct_report: 0, external: 0 },
  "180": { self: 30, manager: 70, peer: 0, direct_report: 0, external: 0 },
  "360": { self: 15, manager: 40, peer: 20, direct_report: 15, external: 10 },
};

export const WEIGHT_LABEL: Record<WeightKey, string> = {
  self: "Autoevaluación", manager: "Líder directo", peer: "Compañeros", direct_report: "Colaboradores", external: "Externos",
};

/** Ceros para fuentes que la modalidad no admite; la suma debe ser 100 y el líder > 0. */
export function normalizeWeights(mode: ReviewMode, raw: Partial<CycleWeights> | null | undefined):
  { ok: true; data: CycleWeights } | { ok: false; error: string } {
  const allowed = MODE_KINDS[mode];
  const out = { self: 0, manager: 0, peer: 0, direct_report: 0, external: 0 } as CycleWeights;
  for (const key of Object.keys(out) as WeightKey[]) {
    const v = Number(raw?.[key] ?? 0);
    if (!Number.isFinite(v) || v < 0 || v > 100) return { ok: false, error: "Cada ponderación debe estar entre 0 y 100" };
    out[key] = allowed.includes(key) ? v : 0;
  }
  const total = Object.values(out).reduce((a, b) => a + b, 0);
  if (total !== 100) return { ok: false, error: `Las ponderaciones deben sumar 100 (suman ${total})` };
  if (out.manager <= 0) return { ok: false, error: "El líder directo debe tener ponderación" };
  return { ok: true, data: out };
}

export const STATE_LABEL: Record<string, string> = {
  draft: "Borrador", open: "En curso", closed: "Cerrado", archived: "Archivado",
};

/** Umbrales de confidencialidad (también aplicados en la base de datos). */
export const ANONYMITY_MIN_RESPONSES = 3;
export const GROUP_MIN_SUBJECTS = 5;
