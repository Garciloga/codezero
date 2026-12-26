import type { createAdminSupabase } from "../admin";
import type { AttendancePdfBrand } from "./enterprise-export.mjs";

export function loadAttendancePdfBrand(
  admin: ReturnType<typeof createAdminSupabase>,
  organizationId: string,
): Promise<AttendancePdfBrand>;
