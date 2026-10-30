import 'server-only';
import {workspaceUser} from '../workspace-server';
import {createAdminSupabase} from '../admin';
import {detroidEnabled} from './server';
import {campaignRunService} from './campaign-run-service';
import {supabaseCampaignRunRepository} from './supabase-campaign-run-repository';
import {PRISMA_SUPPLIER_CAMPAIGN} from './scenarios/prisma-supplier-campaign';
import type {CampaignDefinition} from './causal-campaign';

/** Default OFF. Requires the Detroid gate plus its own explicit flag; no production change. */
export function prismaCausalEnabled(env: Record<string, string | undefined> = process.env) {
  return env.CODEZERO_PRISMA_CAUSAL === '1' && detroidEnabled(env);
}
/** Immutable registry: only published, versioned definitions. */
const REGISTRY: CampaignDefinition[] = [PRISMA_SUPPLIER_CAMPAIGN];
export const campaignRegistry = async (id: string, version: number) => REGISTRY.find(d => d.id === id && d.version === version) ?? null;

/** Organization comes from the request but is accepted only if the verified user is an active member. */
export async function causalCampaignSession(organizationId: string) {
  if (!prismaCausalEnabled()) return null;
  const session = await workspaceUser(); if (!session) return null;
  const {data, error} = await session.supabase.from('organization_memberships').select('organization_id,role')
    .eq('user_id', session.user.id).eq('organization_id', organizationId).eq('active', true).maybeSingle();
  if (error || !data) return {actor: null, service: null, leader: false} as const;
  const leader = ['owner', 'admin', 'manager', 'supervisor'].includes((data as {role?: string}).role ?? '');
  const actor = {id: session.user.id, organizationId, active: true};
  const service = campaignRunService({repository: supabaseCampaignRunRepository(createAdminSupabase(), actor.id), campaign: campaignRegistry});
  return {actor, service, leader} as const;
}

/** Active organizations of the verified user, for the campaign page selector. */
export async function causalCampaignOrganizations() {
  if (!prismaCausalEnabled()) return null;
  const session = await workspaceUser(); if (!session) return null;
  const m = await session.supabase.from('organization_memberships').select('organization_id,role').eq('user_id', session.user.id).eq('active', true).limit(200);
  if (m.error) throw Error('CAMPAIGN_STORE_UNAVAILABLE');
  const ids = (m.data ?? []).map(r => r.organization_id as string);
  if (!ids.length) return [];
  const o = await session.supabase.from('organizations').select('id,name').in('id', ids).eq('active', true);
  if (o.error) throw Error('CAMPAIGN_STORE_UNAVAILABLE');
  const roles = new Map((m.data ?? []).map(r => [r.organization_id as string, r.role as string]));
  // Role is only a UI hint; the store enforces oversight on every read.
  return ((o.data ?? []) as {id: string; name: string}[]).map(x => ({...x, leader: ['owner', 'admin', 'manager', 'supervisor'].includes(roles.get(x.id) ?? '')}));
}
export const PUBLISHED_CAMPAIGNS = REGISTRY.map(d => ({id: d.id, version: d.version, chapters: d.chapters.map(c => ({id: c.id, title: c.title, month: c.month}))}));
