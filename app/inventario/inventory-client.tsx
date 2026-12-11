"use client";
import { useMemo } from "react";
import { createBrowserSupabase } from "../../lib/supabase";
import { InventoryWorkspace } from "../../components/inventory/InventoryWorkspace";
import type { InventoryRpc } from "../../lib/inventory/workspace.mjs";

/** Uses the signed-in browser session (publishable key); never a service-role client. */
export function useInventoryRpc(): InventoryRpc {
  return useMemo(() => {
    const supabase = createBrowserSupabase();
    return (name: string, args: Record<string, unknown>) => supabase.rpc(name, args);
  }, []);
}

export function InventoryClient({ actor, organizationId, scanner }: { actor:string; organizationId: string; scanner?: { scope?: string; location?: string } }) {
  const rpc = useInventoryRpc();
  return <InventoryWorkspace actor={actor} organizationId={organizationId} rpc={rpc} scanner={scanner} />;
}
