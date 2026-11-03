import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { cleanRecord, cleanFields, PROFILE_FIELDS, funnel, needsMove, isNewVacancy, toCsv, followupMessage, stagesOf } from '../lib/opportunities.ts';
import { grossToNet, netToGross, isrMonthly, monthlyTakeHome } from '../lib/opportunities-tax.ts';
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';
const navHrefs=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[1]));
const navLabels=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[0]));

test('records accept known fields only and default vacancy status', () => {
  const r = cleanRecord('vacancy', { company: ' Acme ', title: 'CSM', url: 'https://example.com/job' });
  assert.equal(r.data.company, 'Acme'); assert.equal(r.data.status, 'pending');
  assert.throws(() => cleanRecord('vacancy', { company: 'A', salaryHack: 1 }), /UNKNOWN_FIELD/);
  assert.throws(() => cleanRecord('vacancy', { company: 'A', url: 'javascript:alert(1)' }), /INVALID_URL/);
  assert.throws(() => cleanRecord('vacancy', { company: 'A', url: 'not a url' }), /INVALID_URL/);
  assert.throws(() => cleanRecord('offer', { title: 'x' }), /COMPANY_REQUIRED/);
  assert.throws(() => cleanRecord('nope', {}), /INVALID_KIND/);
  assert.deepEqual(cleanFields(PROFILE_FIELDS, { targets: ['CS', 'CS', ' Soporte '] }).targets, ['CS', 'Soporte']);
});

test('stages are a single configurable source with sane default', () => {
  assert.equal(stagesOf(null)[0], 'Postulé');
  assert.deepEqual(stagesOf({ stages: ['A', 'B'] }), ['A', 'B']);
});

test('new vacancies are 15 days or less; follow-up reminders', () => {
  const now = new Date('2026-10-22T12:00:00Z');
  assert.equal(isNewVacancy('2026-10-10', now), true);
  assert.equal(isNewVacancy('2026-10-01', now), false);
  assert.equal(needsMove({ turn: 'yo' }, 5, now), true);
  assert.equal(needsMove({ turn: 'ellos', lastContact: '2026-10-20' }, 5, now), false);
  assert.equal(needsMove({ turn: 'ellos', lastContact: '2026-10-10' }, 5, now), true);
  assert.equal(needsMove({ turn: 'yo', closed: true }, 5, now), false);
  assert.match(followupMessage({ contact: 'Ana López', title: 'CSM', company: 'Acme' }, 'en'), /^Hi Ana,.*CSM at Acme/);
});

test('funnel counts applied vacancies by reached stage', () => {
  const st = ['Postulé', 'Me respondieron', 'Entrevista', 'Oferta'];
  const recs = [
    { kind: 'vacancy', data: { status: 'applied', stage: 'Postulé', cvVersion: 'A' } },
    { kind: 'vacancy', data: { status: 'applied', stage: 'Entrevista', cvVersion: 'B', appliedOn: '2026-10-01', respondedOn: '2026-10-05' } },
    { kind: 'vacancy', data: { status: 'pending' } },
  ];
  const f = funnel(recs, st);
  assert.deepEqual(f.steps.map(s => s.count), [2, 1, 1, 0]);
  assert.equal(f.avgResponseDays, 4);
  assert.equal(f.cv[0].version, 'B');
});

test('CSV neutralizes formulas and quotes', () => {
  const csv = toCsv([{ kind: 'vacancy', data: { company: '=HYPERLINK("x")', title: 'a,b' } }]);
  assert.match(csv, /"'=HYPERLINK\(""x""\)"/); assert.match(csv, /"a,b"/);
});

test('tax estimator: ISR table, nómina net, inverse and RESICO', () => {
  assert.equal(isrMonthly(0), 0);
  assert.ok(Math.abs(isrMonthly(20000) - 2604) < 1, 'ISR on 20k ≈ 2,604');
  const n = grossToNet(20000, 'nomina'); assert.ok(n.net > 16500 && n.net < 17000);
  assert.ok(Math.abs(netToGross(n.net, 'nomina') - 20000) < 1);
  assert.equal(grossToNet(20000, 'resico').isr, 200);
  assert.match(grossToNet(400000, 'resico').warning, /RESICO/);
  const t = monthlyTakeHome({ amount: 20000, modality: 'presencial', commuteCost: 100 });
  assert.ok(t.commute > 2000 && t.assumptions.length >= 2);
});

test('module is premium, server-only and wired into the shell', () => {
  const sql = fs.readFileSync('supabase/migrations/20261025090000_opportunities.sql', 'utf8');
  assert.match(sql, /revoke all on public\.opportunity_profiles,public\.opportunity_records from public,anon,authenticated/);
  assert.doesNotMatch(sql, /grant (select|all) [^;]* to authenticated/);
  const route = fs.readFileSync('app/api/opportunities/route.ts', 'utf8');
  assert.match(route, /hasOpportunitiesAccess/); assert.match(route, /trustedWorkspaceMutation/); assert.match(route, /eq\("user_id", g\.userId\)/);
  assert.ok(navHrefs().includes('/oportunidades'));
});
