"use client";
import { useMemo } from "react";
import { createBrowserSupabase } from "../supabase";

import type { InventoryRpc } from "./workspace.mjs";

/** Uses the signed-in browser session (publishable key); never a service-role client. */
export function useInventoryRpc(): InventoryRpc {
  return useMemo(() => {
    const supabase = createBrowserSupabase();
    return (name: string, args: Record<string, unknown>) =>
      supabase.rpc(name, args);
  }, []);
}
