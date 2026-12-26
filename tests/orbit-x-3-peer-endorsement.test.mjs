import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('peer endorsement SQL is opt-in, team-scoped, anti-self and not a certification',()=>{
 const sql=read('supabase/migrations/20261029030000_orbit_x_peer_endorsements.sql');
 for(const part of ['enable row level security','revoke all on public.orbit_skill_endorsements','grant execute on function public.orbit_give_skill_endorsement','p_actor=p_subject','a.team_id=p_team','c.enabled','m.active','on conflict do nothing','delete from public.orbit_skill_endorsements'])assert.ok(sql.includes(part),part);
 assert.doesNotMatch(sql,/grant (insert|select|update|delete) on public\.orbit_skill_endorsements to authenticated/);
});
test('secure server actions derive author from session and limit traffic',()=>{
 const route=read('app/api/teams/endorsements/route.ts'),page=read('app/teams/[organizationId]/endorsements/page.tsx');
 assert.match(route,/trustedWorkspaceMutation/);
 assert.match(route,/consumeRateLimit/);
 assert.match(route,/p_actor:ctx\.user\.id/);
 assert.doesNotMatch(route,/p_actor:form\.get/);
 assert.match(page,/if\(membership\.error\|\|!membership\.data/);
 assert.match(page,/consents\.data/);
 assert.match(page,/Un respaldo no certifica/);
});
