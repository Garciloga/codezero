import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {KUDOS_STATUS, isKudosAction, isKudosTag, kudosErrorCode, kudosMessage, kudosReason} from '../lib/orbit-kudos.ts';
import {suiteForHref} from '../lib/suite-navigation.ts';
import {P, employeeDb, failure, realPostgres, uid} from './helpers/employee-modules-db.mjs';

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const MIGRATIONS = ['20261029030000_orbit_x_peer_endorsements.sql', '20261226102000_orbit_kudos.sql'];
const TEAM = uid(500);
const BASE = `create table public.profiles(id uuid primary key references auth.users(id), status text not null default 'active');
insert into public.profiles(id) select id from auth.users;
create table public.organization_teams(id uuid primary key, organization_id uuid, name text, unique(organization_id, id));
create table public.organization_team_members(organization_id uuid, team_id uuid, user_id uuid, primary key(organization_id, team_id, user_id));
insert into public.organization_teams values('${TEAM}','${P.orgA}','Equipo');
insert into public.organization_team_members values('${P.orgA}','${TEAM}','${P.ana}'),('${P.orgA}','${TEAM}','${P.beto}');`;
const consent = (u, on = true, org = P.orgA) => `select public.orbit_set_skill_consent('${org}','${u}',${on});`;
const MSG = 'Gracias por ayudarme con el reporte.';
const give = (from, to, key, {org = P.orgA, skill = 'collaboration', msg = MSG} = {}) => `select public.orbit_give_kudos('${org}','${from}','${to}','${skill}','${msg}','${uid(key)}') v`;
const act = (who, id, what, reason = null, org = P.orgA) => `select public.orbit_kudos_act('${org}','${who}','${id}','${what}',${reason ? `'${reason}'` : 'null'}) v`;

test('mensaje de 10 a 280 y motivo de 5 a 500, sin recortar', () => {
  assert.equal(kudosMessage('  corto '), null);
  assert.equal(kudosMessage('x'.repeat(281)), null);
  assert.equal(kudosMessage('é'.repeat(280)).length, 280);
  assert.equal([...kudosMessage('🎉'.repeat(10))].length, 10, 'cuenta caracteres, no bytes');
  assert.equal(kudosMessage('línea uno\r\nlínea dos'), 'línea uno\nlínea dos');
  assert.equal(kudosReason('abc'), null); assert.equal(kudosReason('ofensivo'), 'ofensivo');
  assert.equal(isKudosTag('leadership'), true); assert.equal(isKudosTag('salario'), false);
  assert.equal(isKudosAction('remove'), true); assert.equal(isKudosAction('approve'), false);
  assert.equal(kudosErrorCode('KUDOS_INVALID_TRANSITION'), 'KUDOS_INVALID_TRANSITION');
  assert.equal(kudosErrorCode(undefined), 'KUDOS_FAILED');
  assert.ok(Object.values(KUDOS_STATUS).every(s => s.text));
  assert.equal(suiteForHref('/teams/' + P.orgA + '/endorsements'), 'people');
});

test('SQL: solo dentro de la empresa, con consentimiento, nunca a uno mismo y 10 al día', async () => {
  const db = await employeeDb(MIGRATIONS, BASE);
  const one = async q => (await db.query(q)).rows[0].v;
  assert.match(await failure(db.query(give(P.ana, P.beto, 1))), /KUDOS_FORBIDDEN/, 'sin consentimiento');
  await db.exec(consent(P.beto) + consent(P.solo) + consent(P.bruno, true, P.orgB));
  assert.match(await failure(db.query(give(P.ana, P.ana, 1))), /KUDOS_SELF/);
  assert.match(await failure(db.query(give(P.ana, P.bruno, 1))), /KUDOS_FORBIDDEN/, 'otra empresa');
  assert.match(await failure(db.query(give(P.bruno, P.beto, 1))), /KUDOS_FORBIDDEN/, 'remitente de otra empresa');
  assert.match(await failure(db.query(give(P.gone, P.beto, 1))), /KUDOS_FORBIDDEN/, 'exmiembro');
  assert.match(await failure(db.query(give(P.ana, P.beto, 1, {msg: 'corto'}))), /KUDOS_INVALID/);
  assert.match(await failure(db.query(give(P.ana, P.beto, 1, {skill: 'dinero'}))), /KUDOS_INVALID/);
  const first = await one(give(P.ana, P.beto, 1));
  assert.equal(await one(give(P.ana, P.beto, 1)), first, 'doble clic no duplica');
  await one(give(P.ana, P.solo, 2)); // sin compartir equipo: es a nivel empresa
  for (let i = 3; i <= 10; i++) await one(give(P.ana, P.beto, i));
  await one(act(P.ana, first, 'delete'));
  assert.match(await failure(db.query(give(P.ana, P.beto, 11))), /KUDOS_DAILY_LIMIT/, 'borrar no devuelve cupo');
  assert.equal(await one(give(P.beto, P.solo, 12)).then(Boolean), true, 'el cupo es por persona');
  await db.close();
});

test('SQL: quien recibe comparte, oculta o reporta; quien envía borra; un admin ajeno resuelve', async () => {
  const db = await employeeDb(MIGRATIONS, BASE);
  const one = async q => (await db.query(q)).rows[0].v, row = async id => (await db.query(`select * from public.orbit_kudos where id='${id}'`)).rows[0];
  await db.exec(consent(P.beto) + consent(P.solo) + consent(P.admin));
  const k = await one(give(P.ana, P.beto, 1));
  for (const [who, what] of [[P.ana, 'share'], [P.other, 'hide'], [P.beto, 'delete'], [P.admin, 'remove'], [P.bruno, 'share'], [P.gone, 'share']])
    assert.match(await failure(db.query(act(who, k, what))), /KUDOS_NOT_FOUND/, what);
  assert.equal((await row(k)).shared_at, null, 'privado por defecto');
  assert.equal(await one(act(P.beto, k, 'share')), true); assert.equal(await one(act(P.beto, k, 'share')), false);
  assert.match(await failure(db.query(act(P.beto, k, 'report', 'no'))), /KUDOS_REASON_REQUIRED/);
  assert.equal(await one(act(P.beto, k, 'report', 'Me incomoda este mensaje')), true);
  let r = await row(k); assert.equal(r.shared_at, null); assert.ok(r.hidden_at);
  assert.match(await failure(db.query(act(P.beto, k, 'share'))), /INVALID_TRANSITION/);
  // Quien envió lo borra con el reporte abierto: el texto se conserva para revisarlo y luego se vacía
  await one(act(P.ana, k, 'delete')); r = await row(k); assert.equal(r.message, MSG); assert.ok(r.deleted_at);
  assert.match(await failure(db.query(act(P.lead, k, 'keep'))), /KUDOS_NOT_FOUND/, 'un team leader no resuelve');
  assert.equal(await one(act(P.admin, k, 'keep')), true); assert.equal(await one(act(P.owner, k, 'remove')), false);
  assert.equal((await row(k)).message, null);
  // Un admin no resuelve un reporte de algo que envió o recibió
  const own = await one(give(P.ana, P.admin, 2)); await one(act(P.admin, own, 'report', 'Prueba de reporte'));
  assert.match(await failure(db.query(act(P.admin, own, 'remove'))), /KUDOS_NOT_FOUND/);
  assert.equal(await one(act(P.owner, own, 'remove')), true); assert.equal((await row(own)).message, null);
  const solo = await one(give(P.ana, P.solo, 3));
  assert.match(await failure(db.query(act(P.solo, solo, 'share'))), /KUDOS_NO_TEAM/);
  // Inmutable
  assert.match(await failure(db.exec(`update public.orbit_kudos set message='Otro mensaje distinto' where id='${solo}'`)), /IMMUTABLE/);
  assert.match(await failure(db.exec('delete from public.orbit_kudos')), /permission denied/);
  for (const q of ["update public.orbit_kudos_events set action='SENT'", 'delete from public.orbit_kudos_events']) assert.match(await failure(db.exec(q)), /permission denied|APPEND_ONLY/);
  const ev = (await db.query('select * from public.orbit_kudos_events order by id')).rows;
  assert.ok(ev.some(e => e.action === 'REPORTED' && e.reason === 'Me incomoda este mensaje')); assert.ok(!JSON.stringify(ev).includes(MSG), 'la bitácora no guarda el mensaje');
  // Los reconocimientos actuales siguen igual y apagar el consentimiento no borra kudos
  await db.exec(consent(P.solo, false)); assert.ok((await row(solo)).message);
  for (const role of ['anon', 'authenticated']) {
    await db.exec('set role ' + role);
    assert.match(await failure(db.query('select 1 from public.orbit_kudos')), /permission denied/);
    assert.match(await failure(db.query(act(P.beto, k, 'hide'))), /permission denied/);
    await db.exec('set role service_role');
  }
  await db.close();
});

test('carrera real: 16 envíos a la vez respetan el límite de 10 y la clave de doble clic', async t => {
  const pg = realPostgres(MIGRATIONS, BASE);
  if (!pg) return t.skip('PostgreSQL no está instalado en este equipo');
  try {
    await pg.setup();
    assert.ok((await pg.run('set role service_role;' + consent(P.beto))).ok);
    const r = await pg.all(Array.from({length: 16}, (_, i) => `set role service_role;${give(P.ana, P.beto, i + 1)};`));
    assert.equal(r.filter(x => x.ok).length, 10); assert.ok(r.filter(x => !x.ok).every(x => /KUDOS_DAILY_LIMIT/.test(x.err)));
    const same = await pg.all(Array(6).fill(`set role service_role;${give(P.solo, P.beto, 90)};`));
    assert.equal(new Set(same.map(x => x.out)).size, 1);
    assert.equal((await pg.run('select count(*) from public.orbit_kudos')).out, '11');
  } finally { pg.stop(); }
});

test('contratos: misma sección, misma variable apagada y avisos sin el mensaje', () => {
  const route = read('app/api/teams/endorsements/route.ts'), page = read('app/teams/[organizationId]/endorsements/page.tsx');
  assert.match(route, /p_actor:ctx\.user\.id,p_recipient/);
  for (const m of route.matchAll(/title:'([^']+)'/g)) assert.doesNotMatch(m[1], /\$\{|message/);
  assert.match(page, /<KudosSections/);
  assert.match(read('lib/orbit-peer-feature.ts'), /=== 'true'/);
  assert.doesNotMatch(read('supabase/migrations/20261226102000_orbit_kudos.sql'), /perf_|payroll|compensation_|insert into public\.orbit_skill/);
});
