import 'server-only';
import { createServerSupabase } from '../../supabase-server';
import { requireTalent, moveApplication } from '../server/authz';
import { TALENT_TABLES } from '../core/index.ts';
import { operations, type OperationsRepository } from './service.ts';

/** Session-bound adapter. No privileged client, CRM reads or implicit role provisioning. */
export async function talentOperations() {
  const db = await createServerSupabase();
  const repository: OperationsRepository = {
    async client(s) {
      return await db.from(TALENT_TABLES.clients).select('id,status')
        .eq('organization_id', s.organizationId).eq('id', s.clientId).maybeSingle();
    },
    async vacancy(s, id) {
      return await db.from(TALENT_TABLES.vacancies).select('*')
        .eq('organization_id', s.organizationId).eq('client_id', s.clientId).eq('id', id).maybeSingle();
    },
    async candidate(org, id) {
      return await db.from(TALENT_TABLES.candidates).select('id')
        .eq('organization_id', org).eq('id', id).maybeSingle();
    },
    async application(org, id) {
      return await db.from(TALENT_TABLES.applications).select('*')
        .eq('organization_id', org).eq('id', id).maybeSingle();
    },
    async insertDraft(s, actor, draft) {
      return await db.from(TALENT_TABLES.vacancies).insert({ ...draft,
        organization_id: s.organizationId, client_id: s.clientId, status: 'draft', created_by: actor })
        .select('*').single();
    },
    async updateDraft(s, id, expected, draft) {
      // Foundation trigger owns version increment. The WHERE version closes the read/write race.
      return await db.from(TALENT_TABLES.vacancies).update(draft)
        .eq('organization_id', s.organizationId).eq('client_id', s.clientId).eq('id', id)
        .eq('status', 'draft').eq('version', expected).select('*').maybeSingle();
    },
    async insertApplication(s, actor, vacancyId, candidateId) {
      // Use default sourced stage and shared partial unique index; never upsert identity.
      return await db.from(TALENT_TABLES.applications).insert({ organization_id: s.organizationId,
        vacancy_id: vacancyId, candidate_id: candidateId, created_by: actor }).select('*').single();
    },
  };
  return operations({ repository,
    authorize: (org, permission) => requireTalent(org, permission, 'talent.pipeline'),
    move: moveApplication,
  });
}
