import type { SupabaseClient } from '@supabase/supabase-js';
import { TABLES, TalentError } from './contract.ts';
import type { TableName, Tables, TimelineEvent } from './contract.ts';
import type { TalentStore } from './service.ts';

const LIMIT = 2000;
/**
 * Postgres implementation of the talent persistence port (service_role client, server only).
 * Every query carries `account_id`; the timeline is written by the talent_audit_row trigger
 * in the same transaction as the change.
 */
export class SupabaseTalentStore implements TalentStore {
  db: SupabaseClient;
  constructor(db: SupabaseClient) { this.db = db; }
  async list<T extends TableName>(table: T, accountIds: readonly string[] | null): Promise<Tables[T][]> {
    if (accountIds && !accountIds.length) return [];
    let q = this.db.from(TABLES[table]).select('*').order('updated_at', { ascending: false }).limit(LIMIT);
    if (accountIds) q = q.in('account_id', accountIds as string[]);
    const { data, error } = await q;
    if (error) throw new TalentError('STORE_UNAVAILABLE', error.message);
    return (data ?? []) as Tables[T][];
  }
  async get<T extends TableName>(table: T, accountId: string, id: string): Promise<Tables[T] | null> {
    const { data, error } = await this.db.from(TABLES[table]).select('*').eq('account_id', accountId).eq('id', id).maybeSingle();
    if (error) throw new TalentError('STORE_UNAVAILABLE', error.message);
    return (data ?? null) as Tables[T] | null;
  }
  async insert<T extends TableName>(table: T, row: Tables[T]): Promise<Tables[T]> {
    const { data, error } = await this.db.from(TABLES[table]).insert(row).select('*').single();
    if (error) throw new TalentError(error.code === '23503' ? 'CROSS_ACCOUNT_REFERENCE' : error.code === '23505' ? 'DUPLICATE' : 'STORE_REJECTED', error.message);
    return data as Tables[T];
  }
  async update<T extends TableName>(table: T, accountId: string, id: string, expectedVersion: number, patch: Partial<Tables[T]>, actorId: string): Promise<Tables[T]> {
    const { id: _i, account_id: _a, created_at: _c, version: _v, ...safe } = patch as Record<string, unknown>;
    const { data, error } = await this.db.from(TABLES[table])
      .update({ ...safe, version: expectedVersion + 1, updated_by: actorId, updated_at: new Date().toISOString() })
      .eq('account_id', accountId).eq('id', id).eq('version', expectedVersion).select('*').maybeSingle();
    if (error) {
      const known = ['ARCHIVED_IMMUTABLE', 'INVALID_TRANSITION', 'VERSION_CONFLICT'].find(k => error.message.includes(k));
      throw new TalentError(known ?? (error.code === '23503' ? 'CROSS_ACCOUNT_REFERENCE' : 'STORE_REJECTED'), error.message);
    }
    if (!data) {
      const exists = await this.get(table, accountId, id);
      throw new TalentError(exists ? 'VERSION_CONFLICT' : 'NOT_FOUND');
    }
    return data as Tables[T];
  }
  async assignMember(accountId: string, userId: string) {
    const { error } = await this.db.from('talent_account_members').upsert({ account_id: accountId, user_id: userId, role: 'recruiter' }, { onConflict: 'account_id,user_id', ignoreDuplicates: true });
    if (error) throw new TalentError('STORE_REJECTED', error.message);
  }
  async memberAccounts(userId: string) {
    const { data, error } = await this.db.from('talent_account_members').select('account_id').eq('user_id', userId).limit(500);
    if (error) throw new TalentError('STORE_UNAVAILABLE', error.message);
    return (data ?? []).map(r => r.account_id as string);
  }
  async timeline(accountId: string, entityId?: string): Promise<TimelineEvent[]> {
    let q = this.db.from('talent_timeline').select('*').eq('account_id', accountId).order('at', { ascending: false }).limit(300);
    if (entityId) q = q.eq('entity_id', entityId);
    const { data, error } = await q;
    if (error) throw new TalentError('STORE_UNAVAILABLE', error.message);
    return (data ?? []) as TimelineEvent[];
  }
}
