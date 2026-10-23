import { readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { androidEvidenceTemplate, validateAndroidEvidence } from '../lib/android-physical-acceptance.mjs';

// RV-4 · Usage:
//   node scripts/android-physical-evidence.mjs --template > registro.json
//   node scripts/android-physical-evidence.mjs --check [archivo.json ...]
// Without files, --check reads every record in docs/qa/android-physical/.
const args = process.argv.slice(2);
const root = resolve(import.meta.dirname, '..');
export const EVIDENCE_DIR = resolve(root, 'docs/qa/android-physical');

export function readAndroidEvidence(files) {
  const paths = files.length ? files.map(file => resolve(file)) : existsSync(EVIDENCE_DIR)
    ? readdirSync(EVIDENCE_DIR).filter(name => name.endsWith('.json') && name !== 'TEMPLATE.json').sort().map(name => resolve(EVIDENCE_DIR, name)) : [];
  return paths.map(path => {
    let record;
    try { record = JSON.parse(readFileSync(path, 'utf8')); } catch { return { path, valid: false, accepted: false, errors: ['JSON ilegible.'] }; }
    return { path, ...validateAndroidEvidence(record) };
  });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  if (args[0] === '--template') {
    const output = JSON.stringify(androidEvidenceTemplate(), null, 2) + '\n';
    if (args[1] === '--write') writeFileSync(resolve(EVIDENCE_DIR, 'TEMPLATE.json'), output); else process.stdout.write(output);
  } else if (args[0] === '--check') {
    const rows = readAndroidEvidence(args.slice(1));
    if (!rows.length) console.log('Sin registros de Android físico: aceptación pendiente.');
    for (const row of rows) {
      console.log(`${row.accepted ? 'ACEPTADO' : row.valid ? 'INCOMPLETO' : 'INVÁLIDO'} ${row.path}`);
      for (const error of row.errors) console.log('  - ' + error);
    }
    process.exitCode = rows.some(row => !row.valid) ? 1 : 0;
  } else {
    console.error('Usa --template [--write] o --check [archivo.json ...]');
    process.exitCode = 2;
  }
}
