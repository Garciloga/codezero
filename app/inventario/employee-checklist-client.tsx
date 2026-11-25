"use client";
import { InventoryEmployeeChecklist } from "../../components/inventory/InventoryEmployeeChecklist";
import { useInventoryRpc } from "./inventory-client";

/** Embeds the inventory equipment checklist in other Garciloga flows (offboarding). Uses the browser session. */
export function EmployeeChecklistClient({ organizationId, employeeId, mode }: { organizationId: string; employeeId: string; mode: "onboarding" | "offboarding" }) {
  const rpc = useInventoryRpc();
  return <InventoryEmployeeChecklist rpc={rpc} organizationId={organizationId} employeeId={employeeId} mode={mode} />;
}
