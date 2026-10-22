import type { ActorRole, ConsentRecord, EvidenceReference, Locale } from "./contracts";

export type DisplayMode = "light" | "dark" | "system" | "scheduled";
export type WorkspaceDensity = "comfortable" | "compact";
export type HomeWidgetKey = "progress" | "next_mission" | "notifications" | "team_skills" | "learning_impact";

export interface DesignPreferences {
  readonly userId: string;
  readonly organizationId: string | null;
  readonly mode: DisplayMode;
  readonly density: WorkspaceDensity;
  readonly hiddenWidgets: readonly HomeWidgetKey[];
  readonly guidedTourVersionSeen: string | null;
}

export interface GuidedTourStep {
  readonly key: string;
  readonly allowedRoles: readonly ActorRole[];
  readonly labelByLocale: Readonly<Record<Locale, string>>;
  readonly targetId: string;
}

export interface MobileQuickMission {
  readonly id: string;
  readonly organizationId: string | null;
  readonly positionId: string;
  readonly durationMinutes: 3 | 4 | 5;
  readonly contentRevision: number;
  readonly published: boolean;
}

export interface MobileEvidenceCaptureDraft {
  readonly localDraftId: string;
  readonly missionId: string;
  readonly actorUserId: string;
  readonly organizationId: string | null;
  readonly medium: "camera" | "voice" | "file";
  readonly consent: ConsentRecord;
  readonly uploadedEvidence: EvidenceReference | null;
  readonly status: "local_draft" | "uploading" | "pending_review" | "rejected";
}

/** No UI widgets/routes or native permissions are enabled by these contracts. */
export const MOBILE_FOUNDATION_RELEASED = false as boolean;
