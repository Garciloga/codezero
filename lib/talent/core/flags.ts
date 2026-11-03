// Feature flags: global kill-switch (env) AND per-organization opt-in (talent_feature_flags).
// Default OFF everywhere. Fronts 2–11 must gate their routes with isTalentFeatureEnabled.
export const TALENT_FLAGS = [
  "talent.core", "talent.integration", "talent.network", "talent.pipeline", "talent.interviews", "talent.assessments", "talent.shortlists",
  "talent.intelligence", "talent.offers", "talent.placements", "talent.billing", "talent.candidate_portal", "talent.outcomes",
] as const;
export type TalentFlag = (typeof TALENT_FLAGS)[number];

export type FlagEnv = Record<string, string | undefined>;
export type OrgFlagRow = { flag: string; enabled: boolean };

export function talentGloballyEnabled(env: FlagEnv): boolean {
  return env.TALENT_ENABLED === "1";
}
/** Env override list, e.g. TALENT_FLAGS_DISABLED="talent.billing,talent.offers" (kill switch). */
export function globallyDisabled(env: FlagEnv): Set<string> {
  return new Set(String(env.TALENT_FLAGS_DISABLED ?? "").split(",").map((s) => s.trim()).filter(Boolean));
}

export function isTalentFeatureEnabled(flag: TalentFlag, env: FlagEnv, orgFlags: readonly OrgFlagRow[]): boolean {
  const disabled = globallyDisabled(env);
  if (!talentGloballyEnabled(env) || disabled.has("talent.core") || disabled.has(flag)) return false;
  const on = (f: string) => orgFlags.some((row) => row.flag === f && row.enabled === true);
  return on("talent.core") && (flag === "talent.core" || on(flag));
}
