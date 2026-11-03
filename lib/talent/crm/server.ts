import 'server-only';
import { cookies } from 'next/headers';
import { createAdminSupabase } from '../../admin';
import { getServerUser } from '../../supabase-server';
import { supportSession } from '../../support-session';
import { TalentCrm, MemoryTalentStore } from './service.ts';
import type { TalentStore } from './service.ts';
import { SupabaseTalentStore } from './supabase-store.ts';
import { MemoryCrmAdapter, SupabaseCrmAdapter } from './adapters/existing-crm.ts';
import type { CrmAdapter } from './adapters/existing-crm.ts';
import type { Actor } from './contract.ts';
import { talentFixtureEnabled, talentEnabled, FIXTURE_ACTORS, FIXTURE_COOKIE } from './feature.ts';

type Fixture = { store: MemoryTalentStore; adapter: MemoryCrmAdapter };
const g = globalThis as typeof globalThis & { __talentFixture?: Fixture };
function fixture(): Fixture {
  g.__talentFixture ??= {
    store: new MemoryTalentStore(),
    adapter: new MemoryCrmAdapter([{ ref: '11111111-1111-4111-8111-111111111111', name: 'Logística Demo SA', stage: 'proposal', contact: 'Contacto ficticio' }]),
  };
  return g.__talentFixture;
}

export type TalentSession = { crm: TalentCrm; adapter: CrmAdapter; actor: Actor };
/** Resolves the staff actor. Owners/admins: platform profile. Recruiters: explicit talent_account_members rows only. */
export async function talentSession(): Promise<TalentSession | null> {
  if (talentFixtureEnabled()) {
    const key = (await cookies()).get(FIXTURE_COOKIE)?.value ?? '';
    const base = FIXTURE_ACTORS[key];
    if (!base) return null;
    const f = fixture();
    const actor: Actor = base.role === 'recruiter' ? { ...base, accounts: await f.store.memberAccounts(base.id) } : base;
    return { crm: new TalentCrm(f.store, actor), adapter: f.adapter, actor };
  }
  if (!talentEnabled()) return null;
  const { data: { user } } = await getServerUser();
  if (!user || await supportSession()) return null;
  const admin = createAdminSupabase();
  const { data: profile } = await admin.from('profiles').select('role,status').eq('id', user.id).maybeSingle();
  if (!profile || profile.status !== 'active') return null;
  let actor: Actor;
  if (profile.role === 'owner' || profile.role === 'admin') actor = { id: user.id, role: profile.role, accounts: [] };
  else {
    const accounts = await new SupabaseTalentStore(admin).memberAccounts(user.id).catch(() => []);
    if (!accounts.length) return null;
    actor = { id: user.id, role: 'recruiter', accounts };
  }
  const store: TalentStore = new SupabaseTalentStore(admin);
  return { crm: new TalentCrm(store, actor), adapter: new SupabaseCrmAdapter(admin), actor };
}
