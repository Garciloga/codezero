import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../lib/slack-tenant-server.ts',import.meta.url),'utf8');
const migration=readFileSync(new URL('../supabase/migrations/20261104150000_slack_tenant_oauth.sql',import.meta.url),'utf8');
const events=readFileSync(new URL('../app/api/integrations/slack/events/route.ts',import.meta.url),'utf8');
test('Slack install requests exactly the scopes needed to validate a channel',()=>{
  assert.match(source,/const SCOPES = 'chat:write,channels:read,commands';/);
  assert.match(source,/\['chat:write','channels:read','commands'\].every/);
});
test('reinstallation clears old workspace channel and opt-in',()=>{
  assert.match(source,/notification_channel_id:null/);
  assert.match(source,/notification_categories:\[\]/);
  assert.match(source,/notifications_enabled:false/);
});
test('tenant storage is server-only and uninstall guards recent installations',()=>{
  assert.match(migration,/organization_slack_workspace_owner_idx/);
  assert.match(migration,/enable row level security/);
  assert.match(migration,/revoke all on public.organization_slack_oauth_states/);
  assert.match(events,/lt\('connected_at',cutoff\)/);
});
