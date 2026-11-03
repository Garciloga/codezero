import type { SupabaseClient } from '@supabase/supabase-js';
import { TalentError } from '../contract.ts';
import type { TalentAccount } from '../contract.ts';

/**
 * Read-only bridge to the existing commercial CRM (crm_accounts). This branch never writes to,
 * nor changes the schema of, global CRM entities: a talent account keeps only a soft `crm_ref`.
 */
export type ExternalLead = { ref: string; name: string; stage: string; contact: string | null };
export interface CrmAdapter {
  listImportable(limit?: number): Promise<ExternalLead[]>;
  get(ref: string): Promise<ExternalLead | null>;
}

export class SupabaseCrmAdapter implements CrmAdapter {
  db: SupabaseClient;
  constructor(db: SupabaseClient) { this.db = db; }
  async listImportable(limit = 50): Promise<ExternalLead[]> {
    const { data, error } = await this.db.from('crm_accounts').select('id,name,stage,crm_contacts(full_name)').neq('stage', 'lost').order('updated_at', { ascending: false }).limit(limit);
    if (error) throw new TalentError('CRM_UNAVAILABLE', error.message);
    return (data ?? []).map(toLead);
  }
  async get(ref: string): Promise<ExternalLead | null> {
    const { data, error } = await this.db.from('crm_accounts').select('id,name,stage,crm_contacts(full_name)').eq('id', ref).maybeSingle();
    if (error) throw new TalentError('CRM_UNAVAILABLE', error.message);
    return data ? toLead(data) : null;
  }
}
type Row = { id: string; name: string; stage: string; crm_contacts?: { full_name: string | null }[] | null };
const toLead = (r: Row): ExternalLead => ({ ref: r.id, name: r.name, stage: r.stage, contact: r.crm_contacts?.[0]?.full_name ?? null });

export class MemoryCrmAdapter implements CrmAdapter {
  leads: ExternalLead[];
  constructor(leads: ExternalLead[] = []) { this.leads = leads; }
  async listImportable() { return this.leads.filter(l => l.stage !== 'lost'); }
  async get(ref: string) { return this.leads.find(l => l.ref === ref) ?? null; }
}

/** Maps an external CRM lead into the input of TalentCrm.createAccount; rejects already-linked refs. */
export async function leadToAccountInput(adapter: CrmAdapter, ref: string, existing: Pick<TalentAccount, 'crm_ref'>[]) {
  if (existing.some(a => a.crm_ref === ref)) throw new TalentError('ALREADY_IMPORTED');
  const lead = await adapter.get(ref);
  if (!lead) throw new TalentError('NOT_FOUND', 'crm_lead');
  return { name: lead.name, notes: lead.contact ? `Contacto en CRM: ${lead.contact}` : null, crm_ref: lead.ref };
}
