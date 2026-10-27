import 'server-only';
import {workspaceUser} from './workspace-server';
import {readTeamCoverageSeries} from './competency-coverage-reader';

/** C5 · Off by default; the targets function is a local DRAFT until F2 installs it. */
export const teamCoverageEnabled = (env: Record<string, string|undefined> = process.env) => env.GARCILOGA_TEAM_COVERAGE === '1';

/** Aggregate coverage for the signed-in viewer. The authorized set comes only from
 * training_coverage_targets (same authority as training_history_read); RLS still
 * filters every table read. Returns null when disabled, unauthenticated or out of scope. */
export async function viewerTeamCoverage(org: string, filters: {team?: string|null; position?: string|null} = {}, dates: Date[] = [new Date()]) {
  if (!teamCoverageEnabled()) return null;
  const session = await workspaceUser();
  if (!session) return null;
  const {data, error} = await session.supabase.rpc('training_coverage_targets', {p_org: org});
  if (error) throw Error(error.code === '42501' ? 'FORBIDDEN' : 'COVERAGE_DATA_UNAVAILABLE');
  const ids = (Array.isArray(data) ? data : []).map(row => typeof row === 'string' ? row : (row as Record<string, unknown>).training_coverage_targets).filter((v): v is string => typeof v === 'string');
  return readTeamCoverageSeries(session, org, ids, filters, dates);
}
