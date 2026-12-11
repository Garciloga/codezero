"use client";
import { InventoryWorkspace } from "../../components/inventory/InventoryWorkspace";
import { useInventoryRpc } from "../../lib/inventory/use-rpc";
export { useInventoryRpc };
export function InventoryClient({
  actor,
  organizationId,
  scanner,
}: {
  actor: string;
  organizationId: string;
  scanner?: { scope?: string; location?: string };
}) {
  const rpc = useInventoryRpc();
  return (
    <InventoryWorkspace
      actor={actor}
      organizationId={organizationId}
      rpc={rpc}
      scanner={scanner}
    />
  );
}
