"use client";
import LocalizedClient from "../components/localization/client";
import { useState } from "react";
import styles from "../../components/inventory/inventory.module.css";
import { InventoryEmployeeChecklist } from "../../components/inventory/InventoryEmployeeChecklist";
import { useInventoryRpc } from "./inventory-client";

/** Uses the browser session inside the existing onboarding and offboarding pages. */
export function EmployeeChecklistClient({ organizationId, employeeId, mode, collapsed = false }: {
  organizationId: string;
  employeeId: string;
  mode: "onboarding" | "offboarding";
  collapsed?: boolean;
}) {
  const rpc = useInventoryRpc();
  const [open, setOpen] = useState(false);
  const checklist = <InventoryEmployeeChecklist rpc={rpc} organizationId={organizationId} employeeId={employeeId} mode={mode} />;
  if (collapsed) {
    return <LocalizedClient><details className={styles.surface} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>Equipo de incorporación</summary>
      {open ? checklist : null}
    </details></LocalizedClient>;
  }
  return <LocalizedClient><div className={styles.surface}>{checklist}</div></LocalizedClient>;
}
