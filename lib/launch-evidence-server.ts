import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import {createAdminSupabase} from './admin';
import {fromEvidenceRow,type LaunchEvidence,type LaunchEvidenceRow} from './launch-readiness';

const SHA = /^[0-9a-f]{40}$/;
const COLUMNS = 'gate_id,sha,status,recorded_at,source,passed,total,reviewer,artifact_sha256,note';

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

/** Off until the draft table is applied: LAUNCH_EVIDENCE_STORE=supabase switches the view to the server ledger. */
export const launchEvidenceStoreEnabled = () => process.env.LAUNCH_EVIDENCE_STORE === 'supabase';

export type LoadedEvidence = {records: LaunchEvidence[]; store: 'supabase' | 'local' | 'none'; unavailable: boolean};

/** Evidence written by `npm run launch:gate`. Any read failure means no evidence (fail closed). */
export async function loadLaunchEvidence(sha: string, root = process.cwd()): Promise<LoadedEvidence> {
  if (!SHA.test(sha)) return {records: [], store: 'none', unavailable: false};
  if (launchEvidenceStoreEnabled()) {
    const {data, error} = await createAdminSupabase().from('launch_gate_evidence').select(COLUMNS)
      .eq('sha', sha).order('recorded_at', {ascending: false}).limit(500);
    if (error) return {records: [], store: 'supabase', unavailable: true};
    return {records: (data as LaunchEvidenceRow[]).map(fromEvidenceRow), store: 'supabase', unavailable: false};
  }
  try {
    const records: unknown = JSON.parse(fs.readFileSync(path.join(root, '.launch-evidence', sha, 'evidence.json'), 'utf8'));
    const list = Array.isArray(records) ? records.filter((r): r is LaunchEvidence => !!r && typeof r === 'object' && typeof (r as LaunchEvidence).gateId === 'string') : [];
    return {records: list, store: list.length ? 'local' : 'none', unavailable: false};
  } catch {
    return {records: [], store: 'none', unavailable: false};
  }
}
