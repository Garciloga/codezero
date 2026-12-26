import 'server-only';
import {detroidEnabled,personalDetroidSession} from '../../detroid/server';
import {createAdminSupabase} from '../../admin';
import {PRISMA_ARC} from './arc.ts';
import {createSeasonService} from './season-service.ts';
import {supabaseSeasonRepository} from './supabase-season-repository.ts';
import {versionResolver} from './history.ts';
import {prismaSeasonsFlag} from './flags.ts';

/** Off unless explicitly enabled, and only where Detroid itself is enabled. */
export function prismaSeasonsEnabled(env: Record<string,string|undefined> = process.env) {
  return prismaSeasonsFlag(env) && detroidEnabled(env);
}

/** Reuses the existing personal Detroid session: same auth and entitlement, no new permission. */
export async function prismaSeasonSession() {
  if (!prismaSeasonsEnabled()) return null;
  const session = await personalDetroidSession();
  if (!session) return null;
  const actorId = session.actor.id;
  return {actorId, service: createSeasonService(PRISMA_ARC, supabaseSeasonRepository(createAdminSupabase(), actorId), 'es-MX', versionResolver())};
}
