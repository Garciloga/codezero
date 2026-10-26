import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const VERSIONS = ['20261026090000', '20261026100000', '20261026110000',
  '20261026120000', '20261026130000', '20261026140000', '20261026150000'];
export const MANIFEST = 'docs/qa/academy-360/migration-manifest.json';

/** Offline inventory only: never connects, applies SQL, or certifies a database. */
export function migrationPreflight(manifest, readFile, history) {
  const errors = [];
  const rows = manifest?.migrations;
  if (manifest?.schemaVersion !== 1 || !/^[a-f0-9]{40}$/.test(manifest?.sourceCommit ?? '') ||
      !Array.isArray(rows) || rows.length !== VERSIONS.length) {
    return { status: 'blocked', errors: ['INVALID_MANIFEST'], pending: [], deploymentAuthorized: false };
  }
  for (const [i, row] of rows.entries()) {
    if (row?.version !== VERSIONS[i] || typeof row.path !== 'string' ||
        !new RegExp(`^supabase/migrations/${VERSIONS[i]}_learning_ecosystem_[a-z0-9_]+\\.sql$`).test(row.path) ||
        !/^[a-f0-9]{64}$/.test(row.sha256 ?? '')) {
      errors.push(`INVALID_ENTRY:${VERSIONS[i]}`);
      continue;
    }
    try {
      const hash = createHash('sha256').update(readFile(row.path)).digest('hex');
      if (hash !== row.sha256) errors.push(`CONTENT_MISMATCH:${row.version}`);
    } catch { errors.push(`FILE_UNREADABLE:${row.version}`); }
  }
  let applied = [];
  if (history === undefined) errors.push('HISTORY_REQUIRED');
  else if (history?.schemaVersion !== 1 || !Array.isArray(history.versions) ||
      history.versions.some(v => typeof v !== 'string' || !/^\d{14}$/.test(v)) ||
      new Set(history.versions).size !== history.versions.length) errors.push('INVALID_HISTORY');
  else {
    // Input order is immaterial: Supabase history is a set of version identifiers.
    applied = VERSIONS.filter(v => history.versions.includes(v));
    if (applied.some((v, i) => v !== VERSIONS[i])) errors.push('HISTORY_GAP');
  }
  return {
    status: errors.length ? 'blocked' : 'inventory-consistent', errors,
    sourceCommit: manifest.sourceCommit, applied,
    pending: VERSIONS.filter(v => !applied.includes(v)),
    databaseVerified: false, deploymentAuthorized: false,
  };
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (args.some(a => !a.startsWith('--root=') && !a.startsWith('--history=')) ||
        ['--root=', '--history='].some(prefix => args.filter(a => a.startsWith(prefix)).length > 1)) {
      throw Error('Use --root=checkout --history=history.json');
    }
    const root = resolve(args.find(a => a.startsWith('--root='))?.slice(7) || resolve(import.meta.dirname, '..'));
    const historyPath = args.find(a => a.startsWith('--history='))?.slice(10);
    const manifest = JSON.parse(readFileSync(resolve(root, MANIFEST), 'utf8'));
    const history = historyPath ? JSON.parse(readFileSync(resolve(historyPath), 'utf8')) : undefined;
    const result = migrationPreflight(manifest, p => readFileSync(resolve(root, p)), history);
    console.log(JSON.stringify(result, null, 2));
    process.exitCode = result.status === 'blocked' ? 1 : 0;
  } catch {
    console.error('Preflight bloqueado: revisa argumentos, archivos y JSON. No se ejecutó SQL.');
    process.exitCode = 1;
  }
}
