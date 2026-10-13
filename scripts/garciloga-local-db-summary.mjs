#!/usr/bin/env node
/**
 * Generates a compact, read-only SQL summary from the existing verified
 * readiness query. No network, database client, environment or secrets.
 * Run the printed SQL ONLY in local Supabase Studio (127.0.0.1:54323).
 */
import { buildLocalDbReadinessSql } from './garciloga-local-db-readiness.mjs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAIL = 'select * from final order by gate, resource;';

export function buildLocalDbSummarySql(rawSql = buildLocalDbReadinessSql()) {
  if (typeof rawSql !== 'string' || !rawSql.trimEnd().endsWith(TAIL) ||
      rawSql.split(TAIL).length !== 2) {
    throw new Error('UNEXPECTED_READINESS_SQL_SHAPE');
  }
  const summary = `select gate, diagnostic, count(*)::integer as checks,
       false as e2e_certified, false as production_approved
from final group by gate, diagnostic order by gate, diagnostic;`;
  return rawSql.slice(0, rawSql.lastIndexOf(TAIL)) + summary + '\n';
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.length !== 2) {
    process.stderr.write('USAGE: node scripts/garciloga-local-db-summary.mjs (SQL to stdout)\n');
    process.exitCode = 2;
  } else {
    process.stdout.write(buildLocalDbSummarySql());
  }
}
