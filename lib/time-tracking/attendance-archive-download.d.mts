import type { createAdminSupabase } from "../admin";

export function readAttendanceReportFile(
  admin: ReturnType<typeof createAdminSupabase>,
  organizationId: string,
  jobId: string,
  result: unknown,
  partNumber: number | null,
): Promise<{ bytes: Uint8Array; name: string; contentType: string; sha256: string } | null>;
