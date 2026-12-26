import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseMeetingUrl,meetingProviderLabel,nextOneOnOneAction} from '../lib/growth-suite/one-on-one-model.ts';
const id='00000000-0000-4000-8000-000000000001';
const base={id,organization_id:id,employee_id:'employee',manager_id:'manager',created_by:'manager',starts_at:'2026-11-12T17:00:00Z',status:'proposed',agenda:'Meeting agenda with the manager',agreements:'',meeting_url:'',revision:1,created_at:'',updated_at:''};
test('Google Meet, Teams, Zoom and other https URLs can be stored without shortening tokens',()=>{
 for(const [url,provider] of [
  ['https://meet.google.com/abc-defg-hij','Google Meet'],
  ['https://teams.microsoft.com/l/meetup-join/19%3ameeting?context=abc','Microsoft Teams'],
  ['https://us06web.zoom.us/j/123456789?pwd=Token','Zoom'],
  ['https://acme.webex.com/meet/team','Webex'],
  ['https://meet.jit.si/RoomName','Jitsi Meet'],
  ['https://video.example.com/meet/123','Videollamada externa'],
 ]){
  const parsed=parseMeetingUrl(url);assert.ok(parsed);
  assert.equal(meetingProviderLabel(parsed),provider);
 }
 assert.equal(parseMeetingUrl(''),'');
});
test('reject unsafe, local, embedded credentials, malformed URLs and scripts',()=>{
 for(const u of ['javascript:alert(1)','http://meet.google.com/abc','https://localhost/join','https://127.0.0.1/x',
 'https://intranet.local/video','https://[::1]/room','https://user:pass@zoom.us/j/1','https://zo.om:8080/x',
 'file:///etc/passwd','https://zoom.us/\nscript','https://example.com/'+('x'.repeat(3100))]){
  assert.equal(parseMeetingUrl(u),null,u);
 }
 assert.equal(parseMeetingUrl(null),null);
});
test('participant may revise URL while open with version locking, outsiders and closed meetings cannot',()=>{
 assert.equal(nextOneOnOneAction(base,'employee','set_link'),true);
 assert.equal(nextOneOnOneAction(base,'manager','set_link'),true);
 assert.equal(nextOneOnOneAction({...base,status:'accepted'},'employee','set_link'),true);
 assert.equal(nextOneOnOneAction({...base,status:'completed'},'manager','set_link'),false);
 assert.equal(nextOneOnOneAction({...base,status:'cancelled'},'employee','set_link'),false);
 assert.equal(nextOneOnOneAction(base,'outsider','set_link'),false);
 assert.equal(nextOneOnOneAction({...base,revision:0},'employee','set_link'),false);
});
test('migration only adds a column and preserves participant RLS; API checks origin and revision',()=>{
 const read=(path)=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
 const sql=read('supabase/migrations/20261107120000_one_on_one_meeting_links.sql');
 const route=read('app/api/teams/one-on-ones/route.ts');
 const page=read('app/teams/[organizationId]/one-on-ones/meeting-page.tsx');
 assert.match(sql,/add column if not exists meeting_url/);
 assert.doesNotMatch(sql,/drop policy|grant .*authenticated|disable row level security/i);
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/parseMeetingUrl/);
 assert.match(route,/\.eq\('revision',revision\)/);
 assert.match(route,/nextOneOnOneAction/);
 assert.match(page,/target="_blank" rel="noopener noreferrer nofollow"/);
 assert.match(page,/name="action" value="set_link"/);
});
