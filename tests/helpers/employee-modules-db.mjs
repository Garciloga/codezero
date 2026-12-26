/**
 * Base mínima para probar las migraciones de firmas, cursos, kudos, gastos y viajes sin red ni base remota.
 *  - `employeeDb()`      PGlite en memoria (una conexión).
 *  - `realPostgres()`    clúster temporal de PostgreSQL local para carreras reales entre conexiones; null si no está instalado.
 */
import {PGlite} from '@electric-sql/pglite';
import {spawn, spawnSync} from 'node:child_process';
import {chownSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

export const uid = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
export const migration = name => readFileSync(new URL('../../supabase/migrations/' + name, import.meta.url), 'utf8');
export const rollback = name => readFileSync(new URL('../../supabase/rollbacks/' + name, import.meta.url), 'utf8');

/** Dos empresas: A con dirección, dos líderes y sus equipos; B aparte. */
export const P = {orgA: uid(1), orgB: uid(2), owner: uid(10), admin: uid(11), lead: uid(12), other: uid(13), ana: uid(14), beto: uid(15), solo: uid(16), gone: uid(17), ownerB: uid(20), bruno: uid(21)};

export const BASE_SQL = `
do $$ begin
 if not exists(select 1 from pg_roles where rolname='anon') then create role anon; end if;
 if not exists(select 1 from pg_roles where rolname='authenticated') then create role authenticated; end if;
 if not exists(select 1 from pg_roles where rolname='service_role') then create role service_role bypassrls; end if;
end $$;
grant usage on schema public to anon, authenticated, service_role;
-- Supabase concede permisos amplios a todo lo nuevo: se reproduce para detectar un revoke faltante.
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant execute on functions to anon, authenticated, service_role;
create schema auth; grant usage on schema auth to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text);
grant select, references on auth.users to service_role;
create function auth.uid() returns uuid language sql stable as $f$ select nullif(current_setting('request.jwt.uid', true), '')::uuid $f$;
create schema codezero_private; grant usage on schema codezero_private to service_role;
create schema storage; grant usage on schema storage to service_role;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
create table public.organizations(id uuid primary key, name text not null, active boolean not null default true);
create table public.organization_memberships(
 organization_id uuid not null references public.organizations(id) on delete cascade, user_id uuid not null references auth.users(id) on delete cascade,
 display_name text not null, role text not null, reports_to uuid, active boolean not null default true, primary key(organization_id, user_id));
create table public.user_inbox_notifications(id uuid primary key default gen_random_uuid(), user_id uuid, dedupe_key text, category text, title text, href text, unique(user_id, dedupe_key));
insert into auth.users(id) select ('00000000-0000-4000-8000-' || lpad(n::text, 12, '0'))::uuid from generate_series(10, 60) n;
insert into public.organizations(id, name) values ('${P.orgA}', 'A'), ('${P.orgB}', 'B');
insert into public.organization_memberships(organization_id, user_id, display_name, role, reports_to, active) values
 ('${P.orgA}', '${P.owner}', 'Dueña', 'owner', null, true), ('${P.orgA}', '${P.admin}', 'Admin', 'admin', null, true),
 ('${P.orgA}', '${P.lead}', 'Líder', 'manager', null, true), ('${P.orgA}', '${P.other}', 'Otra líder', 'supervisor', null, true),
 ('${P.orgA}', '${P.ana}', 'Ana', 'learner', '${P.lead}', true), ('${P.orgA}', '${P.beto}', 'Beto', 'learner', '${P.lead}', true),
 ('${P.orgA}', '${P.solo}', 'Sin líder', 'learner', null, true), ('${P.orgA}', '${P.gone}', 'Exmiembro', 'learner', '${P.lead}', false),
 ('${P.orgB}', '${P.ownerB}', 'Dueña B', 'owner', null, true), ('${P.orgB}', '${P.bruno}', 'Bruno', 'learner', null, true);
`;

export async function employeeDb(migrations, extra = '') {
  const db = new PGlite();
  await db.exec(BASE_SQL + extra);
  for (const m of migrations) await db.exec(migration(m));
  await db.exec('set role service_role');
  return db;
}

/** Ejecuta como otro rol y devuelve el código/mensaje del error, o null si pasó. */
export async function failure(promise) {
  try { await promise; return null; } catch (e) { return String(e.message); }
}

function pgBin() {
  const roots = ['/usr/lib/postgresql', '/usr/local/opt/postgresql/bin'];
  if (existsSync(roots[0])) {
    const v = readdirSync(roots[0]).filter(d => existsSync(join(roots[0], d, 'bin', 'initdb'))).sort((a, b) => Number(b) - Number(a))[0];
    if (v) return join(roots[0], v, 'bin');
  }
  return null;
}

/** Clúster temporal por socket local (sin puerto de red). Devuelve {run, all, stop}. */
export function realPostgres(migrations, extra = '') {
  const bin = pgBin();
  if (!bin) return null;
  const dir = mkdtempSync(join(tmpdir(), 'gl-pg-'));
  const root = process.getuid?.() === 0;
  let owner = {};
  if (root) {
    const id = spawnSync('id', ['-u', 'postgres'], {encoding: 'utf8'}), gid = spawnSync('id', ['-g', 'postgres'], {encoding: 'utf8'});
    if (id.status !== 0) { rmSync(dir, {recursive: true, force: true}); return null; }
    owner = {uid: Number(id.stdout), gid: Number(gid.stdout)};
    chownSync(dir, owner.uid, owner.gid);
  }
  const env = {PATH: process.env.PATH ?? '', LANG: 'C.UTF-8'};
  const sync = (cmd, args) => {
    const r = spawnSync(join(bin, cmd), args, {encoding: 'utf8', env, cwd: dir, ...owner});
    if (r.status !== 0) throw new Error(cmd + ': ' + (r.stderr || r.stdout));
  };
  const data = join(dir, 'data');
  sync('initdb', ['-D', data, '-U', 'postgres', '-A', 'trust', '-E', 'UTF8', '--no-sync']);
  sync('pg_ctl', ['-D', data, '-w', '-l', join(dir, 'log'), '-o', `-c listen_addresses='' -c unix_socket_directories='${dir}' -c fsync=off`, 'start']);
  const psql = sql => new Promise(resolve => {
    const child = spawn(join(bin, 'psql'), ['-X', '-q', '-A', '-t', '-v', 'ON_ERROR_STOP=1', '-h', dir, '-U', 'postgres', '-d', 'postgres', '-f', '-'], {env, cwd: dir, ...owner});
    let out = '', err = '';
    child.stdout.on('data', c => { out += c; }); child.stderr.on('data', c => { err += c; });
    child.on('close', code => resolve({ok: code === 0, out: out.trim(), err}));
    child.stdin.end(sql);
  });
  const stop = () => {
    spawnSync(join(bin, 'pg_ctl'), ['-D', data, '-m', 'immediate', 'stop'], {env, cwd: dir, ...owner});
    rmSync(dir, {recursive: true, force: true});
  };
  const setup = async () => {
    const f = join(dir, 'setup.sql');
    writeFileSync(f, BASE_SQL + extra + migrations.map(migration).join('\n'));
    const r = await psql(readFileSync(f, 'utf8'));
    if (!r.ok) { stop(); throw new Error(r.err); }
  };
  return {setup, stop, run: psql, all: list => Promise.all(list.map(psql))};
}
