import type { createAdminSupabase } from "../admin";
import type { JobResult } from "../ops-server";

export function runAttendanceReportJob(
  admin: ReturnType<typeof createAdminSupabase>,
  job: { id: string; lease: string; payload: Record<string, unknown> },
  deadline: number,
  now?: () => number,
): Promise<JobResult>;
