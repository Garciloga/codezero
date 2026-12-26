export const COMMITMENT_STATUS = ["pending", "completed"] as const;
export type CommitmentStatus = typeof COMMITMENT_STATUS[number];

export function isCommitmentDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^[2-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + "T00:00:00Z");
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const CUSTOMER_CHANNELS = ["email", "phone", "whatsapp", "web"] as const;

export const customerRoute = (org: string) => `/service-360/${org}/customers`;

export function customerField(form: FormData, key: string, max: number) {
  const value = form.get(key);
  if (typeof value !== "string" || /[\u0000\uD800-\uDFFF]/u.test(value)) return null;
  const trimmed = value.trim();
  return trimmed.length <= max ? trimmed : null;
}

export type CustomerSearch = {
  status: "idle" | "results" | "failed";
  rows: { id: string; display_name: string; company: string | null }[];
};

export type HarkatSupportCounts = { total: number; open: number; resolved: number };

// The boundary accepts precisely the aggregate contract and ignores unrecognized data.
export function harkatSupportCounts(input: unknown): HarkatSupportCounts | null {
  if (!input || typeof input !== "object") return null;
  const values = input as Record<string, unknown>;
  const { total, open, resolved } = values;
  if (typeof total !== "number" || typeof open !== "number" || typeof resolved !== "number" ||
      ![total, open, resolved].every((value) => Number.isSafeInteger(value) && value >= 0) ||
      total !== open + resolved) return null;
  return { total, open, resolved };
}
