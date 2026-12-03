export function resolveMultisitePresence(input: {
  organizationId: string; employeeId: string;
  employee: { id: string; organization_id: string; active: boolean } | null;
  policy: { organization_id: string; employee_id: string; mode: string; authorized_branch_ids: string[] } | null;
  branches: { id: string; organization_id: string; active: boolean; presence_enabled: boolean }[];
  requestedBranchId?: string | null;
}): { decision: "BLOCKED" | "NOT_REQUIRED" | "VERIFY_GPS_QR"; branchId: string | null; reason: string };
