import { planContextFromRows, type PlanLayoutServerContext } from './plan-layout-context.ts';

type Client = { from: (t: string) => any };
/** Lectura RLS con la sesión del usuario. Solo se invoca con GARCILOGA_ADAPTIVE_NAV=1. */
export async function readPlanLayoutContext(supabase: Client, organizationId: string | null, userId: string | null): Promise<PlanLayoutServerContext | null> {
  if (!organizationId || !userId) return null;
  try {
    const [ent, seats] = await Promise.all([
      supabase.from('organization_module_entitlements').select('entitlement_key,seat_limit,valid_until,active,sources').eq('organization_id', organizationId),
      supabase.from('organization_module_seats').select('entitlement_key,user_id').eq('organization_id', organizationId),
    ]);
    return planContextFromRows(ent.data ?? null, seats.data ?? null, userId, Boolean(ent.error || seats.error));
  } catch {
    return planContextFromRows(null, null, userId, true);
  }
}
