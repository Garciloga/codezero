import test from 'node:test';
import assert from 'node:assert/strict';
import {validNotificationOrganization,validNotificationCategory,validNotificationLocale,scheduledNotificationAt,validateNotificationTemplate,renderNotificationOverride,canManageNotificationOrganization,canDeliverNotificationOrganization} from '../lib/notification-delivery-policy.mjs';
const org='123e4567-e89b-42d3-a456-426614174000';
test('schedule only accepts bounded timezone-explicit dates',()=>{
 const now=Date.parse('2026-10-16T16:00:00Z');
 assert.equal(scheduledNotificationAt(null,now),null);
 assert.equal(scheduledNotificationAt('2026-10-17T16:00:00Z',now),'2026-10-17T16:00:00.000Z');
 assert.throws(()=>scheduledNotificationAt('2026-10-17T16:00:00',now),/INVALID_SCHEDULE/);
 assert.throws(()=>scheduledNotificationAt('2026-10-01T16:00:00Z',now),/INVALID_SCHEDULE/);
 assert.throws(()=>scheduledNotificationAt('2027-12-01T16:00:00Z',now),/INVALID_SCHEDULE/);
 assert.throws(()=>scheduledNotificationAt('2026-02-31T16:00:00Z',Date.parse('2026-02-01T16:00:00Z')),/INVALID_SCHEDULE/);
 assert.throws(()=>scheduledNotificationAt('2026-10-17T24:00:00Z',now),/INVALID_SCHEDULE/);
 assert.equal(scheduledNotificationAt('2026-10-17T16:00:00.120Z',now),'2026-10-17T16:00:00.120Z');
});
test('tenant and category boundaries',()=>{
 assert.equal(validNotificationOrganization(org),true);
 assert.equal(validNotificationOrganization('someone-else'),false);
 assert.equal(validNotificationCategory('ticket'),true);
 assert.equal(validNotificationCategory('payment'),false);
 assert.equal(validNotificationLocale('es'),true);
 assert.equal(validNotificationLocale('de'),false);
 assert.equal(canManageNotificationOrganization({active:true,role:'admin'},{active:true}),true);
 assert.equal(canManageNotificationOrganization({active:true,role:'employee'},{active:true}),false);
 assert.equal(canDeliverNotificationOrganization({active:false,role:'admin'},{active:true}),false);
});
test('tenant template allows plain text only, never injected links or markup',()=>{
 assert.deepEqual(validateNotificationTemplate(' Aviso mensual ',' Hay novedades para tu equipo. '),{subject:'Aviso mensual',body:'Hay novedades para tu equipo.'});
 for(const body of ['https://phishing.test','<script>alert(1)</script>','{{token}}','short'])assert.equal(validateNotificationTemplate('Aviso mensual',body),null);
 assert.equal(validateNotificationTemplate('A\r\nBcc:hi','Message for team'),null);
 const rendered=renderNotificationOverride({subject:'Aviso mensual',body:'Hay novedades para tu equipo.'},'http://127.0.0.1:3000');
 assert.match(rendered.subject,/Garciloga/);
 assert.match(rendered.text,/127.0.0.1:3000\/notifications/);
 assert.throws(()=>renderNotificationOverride({subject:'Valid title',body:'Safe body here'},'https://evil.test/?secret=x'),/INVALID_ORIGIN/);
});
