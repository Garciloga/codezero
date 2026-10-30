/** Strict request decoding for the season API. Unknown keys are rejected. */
import type {Command} from '../../detroid/engine.ts';
import type {ExperienceBand,NarrativeRole} from './types.ts';

type Obj = Record<string, unknown>;
const obj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);
const exact = (v: Obj, keys: string[]) => Object.keys(v).length === keys.length && keys.every(k => Object.hasOwn(v, k));
export const seasonId = (v: unknown): v is string => typeof v === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(v);
const ROLES: readonly NarrativeRole[] = ['employee','team_leader','admin'];
const BANDS: readonly ExperienceBand[] = ['new','practiced','senior'];

export type SeasonWrite =
  | {action:'start'; id:string; role:NarrativeRole; experience:ExperienceBand; comparisonAuthorized:boolean}
  | {action:'decide'; id:string; revision:number; command:Command}
  | {action:'explore'; id:string; chapterKey:string; asRole:NarrativeRole; commands:Command[]};

function command(v: unknown): v is Command {
  return obj(v) && exact(v, ['requestId','node','choice','reason','confidence','assistance'])
    && [v.requestId, v.node, v.choice].every(seasonId)
    && typeof v.reason === 'string' && v.reason.trim().length >= 10 && v.reason.length <= 4000
    && Number.isInteger(v.confidence) && Number(v.confidence) >= 0 && Number(v.confidence) <= 100
    && (v.assistance === 'independent' || v.assistance === 'guided');
}

export function decodeSeasonWrite(v: unknown): SeasonWrite|null {
  if (!obj(v) || !seasonId(v.id)) return null;
  if (v.action === 'start' && exact(v, ['action','id','role','experience','comparisonAuthorized'])
    && ROLES.includes(v.role as NarrativeRole) && BANDS.includes(v.experience as ExperienceBand) && typeof v.comparisonAuthorized === 'boolean') return v as SeasonWrite;
  if (v.action === 'explore' && exact(v, ['action','id','chapterKey','asRole','commands']) && seasonId(v.chapterKey)
    && ROLES.includes(v.asRole as NarrativeRole) && Array.isArray(v.commands) && v.commands.length <= 50 && v.commands.every(command)) return v as SeasonWrite;
  if (v.action === 'decide' && exact(v, ['action','id','revision','command']) && Number.isSafeInteger(v.revision) && Number(v.revision) >= 1 && command(v.command)) return v as SeasonWrite;
  return null;
}

const CONFLICT = ['REVISION_CONFLICT','STALE_DECISION','IDEMPOTENCY_CONFLICT','VARIANT_MISMATCH'];
const INVALID = ['INVALID_COMMAND','INVALID_TRANSITION','TOO_MANY_COMMANDS','INVALID_EXPLORATION'];
export function seasonFailureStatus(code: string): {status:number; error:string} {
  if (code === 'ATTEMPT_NOT_FOUND') return {status:404, error:code};
  if (code === 'FORBIDDEN' || code === 'EXPLORATION_FORBIDDEN') return {status:403, error:code};
  if (CONFLICT.includes(code)) return {status:409, error:code};
  if (INVALID.includes(code)) return {status:400, error:code};
  return {status:500, error:'SEASON_UNAVAILABLE'};
}
