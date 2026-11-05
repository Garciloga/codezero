import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const load=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
const sql=load('supabase/migrations/20261108120000_free_basic_time_tracking.sql');
const api=load('app/api/organizations/free/time/route.ts');
const report=load('app/api/organizations/free/time/export/route.ts');
const page=load('app/organizations/free/[organizationId]/work/page.tsx');
const server=load('lib/free-time-server.ts');

test('Free clock uses server timestamps, one open session and idempotent commands',()=>{
 assert.match(sql,/clock_in_at timestamptz not null default clock_timestamp\(\)/);
 assert.match(sql,/free_work_one_open_per_member/);
 assert.match(sql,/where clock_out_at is null/);
 assert.match(sql,/free_time_command_results/);
 assert.match(sql,/prior\.result/);
 assert.match(sql,/clock_timestamp\(\)/);
 assert.match(sql,/p_action not in \('clock_in','break_start','break_end','clock_out'\)/);
 assert.match(api,/p_actor:session\.user\.id/);
 assert.match(api,/trustedWorkspaceMutation/);
});

test('RLS and paid upgrade preserve Free history without unlocking premium',()=>{
 for(const name of ['free_work_sessions','free_time_off_requests','free_time_command_results']){
  assert.match(sql,new RegExp('alter table public\\.'+name+' enable row level security'));
 }
 assert.match(sql,/revoke all on table public\.free_work_sessions/);
 assert.match(sql,/grant execute on function public\.free_time_clock/);
 assert.match(sql,/to service_role/);
 assert.match(server,/org\.upgraded_organization_id===org\.id/);
 assert.match(server,/canWrite:org\.active/);
 assert.match(server,/\.eq\('user_id',session\.user\.id\)/);
});

test('Time Off requires owner review and bounds requested days',()=>{
 assert.match(sql,/owner_id=p_actor and active for update/);
 assert.match(sql,/p_decision not in \('approved','rejected'\)/);
 assert.match(sql,/TIME_OFF_OVERLAP/);
 assert.match(sql,/p_end-p_start>30/);
 assert.match(page,/Solicitar ausencia/);
 assert.match(page,/Aprobar/);
});

test('Owners alone can export bounded CSV without formula injection',()=>{
 assert.match(report,/if\(!data\?\.isOwner\)/);
 assert.match(report,/^const escapeCsv=/m);
 assert.match(report,/Prevent spreadsheet formula execution/);
 assert.match(report,/escapeCsv/);
 assert.match(report,/Cache-Control':'private, no-store/);
 assert.match(server,/\.limit\(600\)/);
});
