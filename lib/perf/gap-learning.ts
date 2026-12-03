// Performance gaps -> Academia course assignment suggestions.
// Input is ONLY the skills-gap result of a performance review (required vs current level per competency).
// Attendance, absences, address or any private data must never feed this suggestion.
import { ASSIGNABLE_COMPETENCIES } from "../draft-course-assignment-policy.ts";

export type GapInput = { competency_key: string; gap: number | null };
export type GapSuggestion = { competency: string; gap: number; emphasis: "base" | "focused" | "intensive" };

const ASSIGNABLE = new Set<string>(ASSIGNABLE_COMPETENCIES as readonly string[]);

export function gapLearningSuggestions(rows: readonly GapInput[], limit = 3): GapSuggestion[] {
  return rows
    .filter((r): r is { competency_key: string; gap: number } =>
      typeof r.gap === "number" && Number.isFinite(r.gap) && r.gap >= 0.5 && ASSIGNABLE.has(r.competency_key))
    .sort((a, b) => b.gap - a.gap || a.competency_key.localeCompare(b.competency_key))
    .slice(0, Math.max(0, limit))
    .map(r => ({ competency: r.competency_key, gap: Math.round(r.gap * 100) / 100,
      emphasis: r.gap >= 1.5 ? "intensive" : r.gap >= 1 ? "focused" : "base" }));
}

export function courseAssignmentHref(org: string, person: string, s: GapSuggestion): string {
  const q = new URLSearchParams({ competencia: s.competency, intensidad: s.emphasis, persona: person });
  return `/teams/${encodeURIComponent(org)}/courses?${q.toString()}`;
}
