#!/usr/bin/env node
/** SQL declaration inventory only: no database connections or migrations. */
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export function declaredTables(sql) {
  const clean = sql.replace(/\/\*[\s\S]*?\*\//g, '').replace(/--[^\n]*/g, '');
  const tables = new Set();
  const re = /\bcreate\s+table\s+(?:if\s+not\s+exists\s+)?(?:(?:public|"public")\s*\.\s*)?("[a-z_][a-z0-9_]*"|[a-z_][a-z0-9_]*)(?![a-z0-9_])(?!\s*\.)(?=\s*(?:\(|as\b|of\b|partition\b))/gi;
  for (const match of clean.matchAll(re)) tables.add(match[1].replaceAll('"', '').toLowerCase());
  return [...tables].sort();
}

export function inventoryFromSources(sources) {
  const tables = new Set(), tableFiles = Object.create(null);
  for (const { path, sql } of sources) {
    for (const table of declaredTables(sql)) {
      tables.add(table);
      (tableFiles[table] ??= []).push(path);
    }
  }
  const expected = {
    accounts: ['profiles', 'plans', 'usage_monthly'],
    academy: ['levels', 'lessons', 'lesson_progress', 'exam_attempts', 'project_submissions'],
    organizations: ['organizations', 'organization_memberships'],
    support: ['support_tickets']
  };
  const indicators = Object.fromEntries(Object.entries(expected).map(([name, names]) => [
    name, { observed: names.filter(t => tables.has(t)), not_observed: names.filter(t => !tables.has(t)) }
  ]));
  return {
    inventory_kind: 'STATIC_SQL_DECLARATIONS_ONLY',
    scanned_files: sources.map(s => s.path),
    observed_public_table_names: [...tables].sort(),
    table_source_paths: tableFiles,
    minimum_indicators: indicators,
    caveat: 'SQL declaration does not prove applied schema, RLS, grants, triggers or app behavior.',
    safe_to_apply_migrations: false,
    local_e2e_certified: false,
    production_approved: false
  };
}

export function readLocalSources(root) {
  const sources = [];
  for (const directory of ['supabase/migrations', 'supabase/sandbox/migrations']) {
    let names;
    try { names = readdirSync(resolve(root, directory), { withFileTypes: true }); }
    catch (error) {
      if (error?.code === 'ENOENT') continue;
      throw error;
    }
    for (const entry of names) {
      if (!entry.isFile() || !entry.name.endsWith('.sql')) continue;
      const path = join(directory, entry.name).replaceAll('\\', '/');
      sources.push({ path, sql: readFileSync(resolve(root, path), 'utf8') });
    }
  }
  return sources.sort((a, b) => a.path.localeCompare(b.path));
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  console.log(JSON.stringify(inventoryFromSources(readLocalSources(root)), null, 2));
}
