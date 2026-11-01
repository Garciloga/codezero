import 'server-only';
/** All reads use the user's session client so RLS enforces tenant isolation a second time. */
type DB = any;
const rows = async (q: PromiseLike<{data: any; error: any}>) => { const r = await q; if (r.error) throw Error('BI_READ_UNAVAILABLE'); return (r.data ?? []) as any[]; };
export const MODULE_TABLES: Record<string, {table: string; cols: string; order: string}> = {
 quality: {table: 'business_intel_quality_audits', cols: 'id,subject_type,subject_ref,team,score,critical_failed,state,audited_at', order: 'audited_at'},
 health: {table: 'business_intel_accounts', cols: 'id,name,segment,renewal_on,relationship,satisfaction,is_sample', order: 'created_at'},
 talent: {table: 'business_intel_talent_reviews', cols: 'id,user_id,position_id,fit,decision,created_at', order: 'created_at'},
 process: {table: 'business_intel_process_metrics', cols: 'process_id,metric,value,period_start,stage,source', order: 'period_start'},
 voice: {table: 'business_intel_feedback', cols: 'id,kind,theme,theme_source,impact,rating,status,ticket_ref,created_at', order: 'created_at'},
 services: {table: 'business_intel_service_requests', cols: 'id,service_key,state,satisfaction,renewal_requested,created_at', order: 'created_at'},
};
export async function loadModule(db: DB, org: string, module: string) {
 const by = (t: string, cols = '*', order = 'created_at', limit = 200) => rows(db.from(t).select(cols).eq('organization_id', org).order(order, {ascending: false}).limit(limit));
 const actions = await by('business_intel_actions').then(a => a.filter(x => x.module === module));
 switch (module) {
  case 'quality': return {templates: await by('business_intel_quality_templates'), audits: await by('business_intel_quality_audits', '*', 'audited_at', 500), actions};
  case 'health': return {accounts: await by('business_intel_accounts'), events: await by('business_intel_account_events'), snapshots: await by('business_intel_health_snapshots', '*', 'computed_at', 1000), actions};
  case 'talent': return {positions: await by('business_intel_positions'), profiles: await by('business_intel_talent_profiles', '*', 'updated_at'), reviews: await by('business_intel_talent_reviews'), actions: []};
  case 'process': return {processes: await by('business_intel_processes'), metrics: await by('business_intel_process_metrics', '*', 'period_start', 2000), causes: await by('business_intel_root_causes'), actions};
  case 'voice': return {rules: await by('business_intel_voice_rules'), feedback: await by('business_intel_feedback', '*', 'created_at', 1000), accounts: await by('business_intel_accounts', 'id,name'), actions};
  case 'services': return {requests: await by('business_intel_service_requests', '*', 'created_at'), quotes: await by('business_intel_quotes'), milestones: await by('business_intel_service_milestones'), actions};
 }
 throw Error('UNKNOWN_MODULE');
}
export async function loadMembers(db: DB, org: string) {
 return rows(db.from('organization_memberships').select('user_id,display_name,role').eq('organization_id', org).eq('active', true).order('display_name').limit(500));
}
