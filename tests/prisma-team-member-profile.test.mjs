import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {teamMemberProfile} from '../lib/detroid/team-member-profile.ts';
import {ORG,uid,NOW,member,validated,observed,catalog} from './helpers/prisma-analytics-fixtures.mjs';

const root=resolve(import.meta.dirname,'..');

test('leader member profile uses actual evidence for six-month heatmap without private decisions',()=>{
 const id=uid(41);
 const m=member(41,[...validated(id,'planning',8),...observed(id,'data')]);
 const data=teamMemberProfile({organizationId:ORG,viewerId:uid(1),member:m,catalog,now:NOW});
 assert.equal(data.visibility,'authorized_team_member');
 assert.equal(data.userId,id);
 assert.equal(data.months.length,6);
 assert.equal(data.heatmap.length,data.map.length);
 assert.ok(data.heatmap.every(r=>r.levels.length===6));
 assert.ok(data.heatmap.some(r=>r.levels.some(level=>level>0)));
 assert.ok(data.stateCounts.validated>0);
 const serialized=JSON.stringify(data);
 for(const key of ['"attempts"','"commands"','"reason"','"confidence"','"assistance"','"narrative"','"seasons"','"owner_private"']){
  assert.equal(serialized.includes(key),false,'forbidden field: '+key);
 }
});

test('fail closed on member self-access, wrong organization evidence and plan ownership',()=>{
 const id=uid(42),m=member(42,validated(id,'planning',8));
 assert.throws(()=>teamMemberProfile({organizationId:ORG,viewerId:id,member:m,catalog,now:NOW}),/INVALID_TEAM_MEMBER_SCOPE/);
 const foreign=member(42,[{...m.evidence[0],organization_id:uid(999)}]);
 assert.throws(()=>teamMemberProfile({organizationId:ORG,viewerId:uid(1),member:foreign,catalog,now:NOW}),/INVALID_TEAM_MEMBER_SCOPE/);
 const otherPlan=member(42,m.evidence,{plans:[{id:'p',userId:uid(2),dueAt:NOW.toISOString(),state:'active',goals:[]}]});
 assert.throws(()=>teamMemberProfile({organizationId:ORG,viewerId:uid(1),member:otherPlan,catalog,now:NOW}),/INVALID_TEAM_MEMBER_SCOPE/);
});

test('server authorizes current manager scope before and after member projection; no owner attempts',()=>{
 const server=readFileSync(resolve(root,'lib/detroid/prisma-analytics-server.ts'),'utf8');
 const route=readFileSync(resolve(root,'app/analytics/prisma/equipo/integrante/page.tsx'),'utf8');
 const roster=readFileSync(resolve(root,'app/components/prisma-analytics/team-dashboard.tsx'),'utf8');
 assert.match(server,/readScope\(s,org,'team'\)/);
 assert.match(server,/scope\.members\.find\(m=>m\.userId===memberId\)/);
 assert.match(server,/readMembers\(s,org,subset\)/);
 assert.match(server,/const latest=await readScope\(fresh,org,'team'\)/);
 assert.match(route,/readAuthorizedTeamMember\(parsed\.org,member\)/);
 assert.match(route,/individualTeamMapEnabled\(\)/);
 assert.match(route,/readSharedSeasonMap\(parsed\.org,member,shared\[0\]\.id\)/);
 assert.match(route,/notFound\(\)/);
 assert.match(roster,/Ver perfil y mapas de calor/);
 assert.doesNotMatch(route,/personalDetroidSession|prisma_season_attempt_store|qa-showcase-traces|MarianaViews/);
});

test('employee dashboard uses real organization evidence, and shared decisions only with explicit opt-in',()=>{
 const ui=readFileSync(resolve(root,'app/components/prisma-analytics/team-member-profile.tsx'),'utf8');
 assert.match(ui,/Mapa de calor individual/);
 assert.match(ui,/TeamDecisionMap snapshot=\{sharedMap\}/);
 assert.match(ui,/sharingAvailable/);
 assert.match(ui,/Sin evidencia|ausencia de evidencia/i);
 assert.doesNotMatch(ui,/marianaShowcaseData|mock|replay\(/);
});
