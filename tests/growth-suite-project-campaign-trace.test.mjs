import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('ProjectProof stores immutable-by-client evidence snapshots via transactional trigger',()=>{
 const s=read('supabase/migrations/20261103150900_growth_suite_project_history.sql');
 for(const x of ['suite_enterprise_project_events','project_revision','evidence_snapshot',
 'review_snapshot','last_actor_id','suite_capture_project_event','after insert or update',
 'enable row level security','unique(project_id,project_revision)'])assert.ok(s.includes(x),x);
 assert.ok(s.includes('security invoker'));
 assert.ok(s.includes('grant select on public.suite_enterprise_project_events to authenticated'));
 assert.ok(s.includes('revoke all privileges on public.suite_enterprise_project_events'));
 const api=read('app/api/teams/enterprise-projects/route.ts');
 assert.ok(api.includes('last_actor_id:actor'));
 assert.ok(api.includes(".eq('revision',revision)"));
 assert.ok(api.includes('projectTransition'));
 const screen=read('app/teams/[organizationId]/enterprise-projects/page.tsx');
 assert.ok(screen.includes("from('suite_enterprise_project_events')"));
 assert.ok(screen.includes("eq('organization_id',org)"));
 assert.ok(screen.includes('e.evidence_snapshot'));
 assert.ok(screen.includes('e.review_snapshot'));
 assert.equal((screen.match(/{timeline\(p\)}/g)||[]).length,2);
});
test('training campaign processing audit is confidential and never invents delivered emails',()=>{
 const sql=read('supabase/migrations/20261103151000_growth_suite_campaign_results.sql');
 for(const x of ['enable row level security','suite_training_campaigns c',
   'recipient_id','decision','email_queued','primary key(campaign_id,recipient_id)',
   'grant select on table public.suite_training_campaign_results to authenticated',
   'revoke all privileges on table public.suite_training_campaign_results'])
  assert.ok(sql.includes(x),x);
 assert.ok(!sql.includes('email_delivered'));
 const worker=read('lib/growth-suite/campaign-dispatch.ts');
 for(const x of ['suite_training_campaign_results','internal_created','not_created_or_suppressed','not_eligible',
  "ignoreDuplicates:true","is('revoked_at',null)","eq('active',true)","notify_in_app"])
  assert.ok(worker.includes(x),x);
 assert.ok(worker.indexOf('suite_training_campaign_results')<worker.indexOf("state:'dispatched'"));
 const screen=read('app/teams/[organizationId]/training-campaigns/page.tsx');
 assert.ok(screen.includes('campaignOutcomes'));
 assert.ok(screen.includes("from('suite_training_campaign_results')"));
 assert.ok(screen.includes('not delivered'));
 for(const locale of ['es:{','en:{','pt:{','fr:{'])assert.ok(screen.includes(locale));
});
test('advanced campaign emails remain doubly gated and never sent in QA fixture checks',()=>{
 const worker=read('lib/growth-suite/campaign-dispatch.ts');
 assert.ok(worker.includes("CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'"));
 assert.ok(worker.includes("notificationEmailEnabled()"));
 const cron=read('app/api/cron/growth-campaigns/route.ts');
 assert.ok(cron.includes("workerAuthorized(req)"));
 assert.ok(cron.includes("CODEZERO_GROWTH_CAMPAIGN_EMAIL_DISPATCH==='1'"));
});

test('training campaign cron atomically claims, fences completion and recovers abandoned work',()=>{
 const migration=read('supabase/migrations/20261103151100_growth_suite_campaign_claims.sql');
 for(const x of [
  "state in ('draft','scheduled','processing','dispatched','cancelled')",
  "for update skip locked", "processing_started_at<now()-interval '15 minutes'",
  "where c.id=candidates.id","security invoker",
  "revoke all on function public.claim_suite_training_campaigns(integer) from public,anon,authenticated",
  "grant execute on function public.claim_suite_training_campaigns(integer) to service_role"
 ])assert.ok(migration.includes(x),x);
 const worker=read('lib/growth-suite/campaign-dispatch.ts');
 assert.ok(worker.includes("admin.rpc('claim_suite_training_campaigns',{p_limit:15})"));
 assert.ok(worker.includes("eq('state','processing')"));
 assert.ok(worker.includes("eq('processing_started_at',item.processing_started_at)"));
 assert.ok(!worker.includes(".eq('state','scheduled').lte('starts_at'"));
 const api=read('app/api/teams/training-campaigns/route.ts');
 assert.ok(api.includes("eq('state','scheduled')")); // in-flight claims cannot be cancelled or rescheduled
 assert.ok(api.includes("if(action==='cancel')"));
});

test('campaign scheduling and processing states show accurate ES/EN/PT/FR labels',()=>{
 const ui=read('app/teams/[organizationId]/training-campaigns/page.tsx');
 for(const word of ['const campaignUi={','es:{heading:','en:{heading:','pt:{heading:','fr:{heading:',
 'state:{draft:',"processing:'Procesando'","processing:'Processing'","processing:'Em processamento'","processing:'En cours de traitement'","{u.state[row.state as keyof typeof u.state]??row.state}","{u.intro}","{u.submit}","{u.cancel}"])
  assert.ok(ui.includes(word),word);
 assert.ok(!ui.includes('Não são enviados e-mails'));
});
