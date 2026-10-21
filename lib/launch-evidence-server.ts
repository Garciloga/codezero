import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type {LaunchEvidence} from './launch-readiness';

const SHA = /^[0-9a-f]{40}$/;

/** Deployed SHA from Vercel, an explicit override, or the local checkout (dev only). */
export function currentReleaseSha(root = process.cwd()): string | null {
  const fromEnv = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.LAUNCH_GATE_SHA;
  if (fromEnv) return SHA.test(fromEnv) ? fromEnv : null;
  try {
    const head = fs.readFileSync(path.join(root, '.git', 'HEAD'), 'utf8').trim();
    const ref = head.startsWith('ref: ') ? head.slice(5) : null;
    const sha = ref ? fs.readFileSync(path.join(root, '.git', ref), 'utf8').trim() : head;
    return SHA.test(sha) ? sha : null;
  } catch {
    return null;
  }
}

/** Evidence written by `npm run launch:gate`. Missing or unreadable files mean no evidence (fail closed). */
export function readLaunchEvidence(sha: string, root = process.cwd()): LaunchEvidence[] {
  if (!SHA.test(sha)) return [];
  try {
    const records: unknown = JSON.parse(fs.readFileSync(path.join(root, '.launch-evidence', sha, 'evidence.json'), 'utf8'));
    return Array.isArray(records) ? records.filter((r): r is LaunchEvidence => !!r && typeof r === 'object' && typeof (r as LaunchEvidence).gateId === 'string') : [];
  } catch {
    return [];
  }
}
