export type RotationPeriod = { from: string; to: string; month?: string; label?: string };
export type RotationDepartment = { name: string; openingHeadcount: number; closingHeadcount: number; hires: number; rehires: number; departures: number; averageHeadcount: number; rotationPercent: number | null };
export type RotationSummary =
  | { status: 'AVAILABLE'; openingHeadcount: number; closingHeadcount: number; averageHeadcount: number; hires: number; rehires: number; departures: number; transfers: number; rotationPercent: number | null }
  | { status: 'UNAVAILABLE'; reason: string; missing?: number };
export function rotationPeriod(query: { mes?: string; desde?: string; hasta?: string }, today: string): RotationPeriod | null;
export function previousPeriod(period: RotationPeriod): RotationPeriod;
export function summarizeRotationReadModel(organizationId: string, period: RotationPeriod, model: unknown): RotationSummary;
export function departmentRows(model: unknown): RotationDepartment[];
export function rotationDelta(current: RotationSummary, previous: RotationSummary): number | null;
