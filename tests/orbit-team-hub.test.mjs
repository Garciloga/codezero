import test from 'node:test';
import assert from 'node:assert/strict';
import {teamHubLinks,teamHubResultMessage} from '../lib/orbit-team-hub.ts';
const org='00000000-0000-4000-8000-000000000001';
const urls=role=>teamHubLinks(org,role).flatMap(g=>g.items.map(i=>i[1]));
test('learner hub separates personal learning from management',()=>{assert.deepEqual(urls('learner'),['/teams/'+org+'/mi-trayectoria','/inicio?vista=alumno','/teams/'+org+'/tasks']);});
test('manager and supervisor keep operational destinations without company administration',()=>{for(const role of ['manager','supervisor']){assert.ok(urls(role).includes('/teams/'+org+'/assign'));assert.ok(urls(role).includes('/teams/'+org+'/monthly'));assert.ok(!urls(role).some(h=>/permissions|invite|settings|empresa=/.test(h)));}});
test('company administrators retain tenant-specific analytic and permission tools',()=>{for(const role of ['owner','admin']){assert.ok(urls(role).includes('/analytics?empresa='+org));assert.ok(urls(role).includes('/teams/'+org+'/permissions'));assert.ok(!urls(role).some(h=>h.startsWith('/admin')));}});
test('unknown role gains no management by label or platform privilege',()=>{for(const role of ['platform_owner','outsider',''])assert.deepEqual(urls(role),urls('learner'));});

test('operation feedback retains historical delivery distinctions and rejects arbitrary reflected text',()=>{
 assert.match(teamHubResultMessage('mail_queued'),/entrega al buzón no está confirmada/);
 assert.match(teamHubResultMessage('mail_failed'),/comparte el enlace/);
 assert.match(teamHubResultMessage('invitation_pending'),/correo invitado/);
 assert.equal(teamHubResultMessage('saved'),'Cambios guardados.');
 assert.ok(!teamHubResultMessage('PRIVATE_QUERY').includes('PRIVATE_QUERY'));
});
