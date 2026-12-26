import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('shared decision tree loads only for authorized organization and explicitly openable member',()=>{
 const page=get('app/teams/[organizationId]/suite-360/page.tsx');
 assert.match(page,/requireOrganization\(org,LEADERS\)/);
 assert.match(page,/loadOrganizationCommand\(session,'all'\)/);
 assert.match(page,/initialSection==='decisiones'/);
 assert.match(page,/isUuid\(integrante\)/);
 assert.match(page,/command\?\.people\.find\(p=>p\.id===integrante&&typeof p\.href==='string'/);
 assert.match(page,/!consented/);
 assert.match(page,/sharedSeasonList\(org,member\.id\)/);
 assert.match(page,/readSharedSeasonMap\(org,member\.id,selected\)/);
 assert.match(page,/!attempts\.some\(a=>a\.id===selected\)/);
 assert.match(page,/sharedDecision=\{memberId:member\.id/);
});
test('embedded graph is the real consent-checked Detroid component, not a planned demo tree',()=>{
 const page=get('app/components/enterprise/enterprise-suite-360.tsx');
 assert.match(page,/import\('\.\.\/prisma-team-decision-map\/team-decision-map'\)/);
 assert.match(page,/SharedTeamDecisionMap snapshot=\{sharedDecision\.snapshot\}/);
 assert.match(page,/sharedDecision\.attempts\.length/);
 assert.match(page,/No se muestran decisiones privadas/);
 assert.match(page,/No se presentan rutas futuras como resultados/);
 assert.doesNotMatch(page,/syntheticPlannedMonthsMap|syntheticSevenMonthMap|DEMO_CAUSAL_NODES/);
});
test('share RPC checks active permission and consent both before and after reading an attempt',()=>{
 const source=get('lib/prisma-evolution/narrative/team-sharing-server.ts');
 assert.match(source,/prisma_season_team_share_read/);
 assert.match(source,/p_check_only:false/);
 assert.match(source,/p_check_only:true/);
 assert.match(source,/check\.data\?\.authorized!==true/);
 assert.match(source,/Number\(check\.data\.revision\)!==a\.revision/);
});
