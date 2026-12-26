/** Exact decoder for the QA-only position season endpoint. */
import {POSITION_TREE_KEYS} from '../position-trees.ts';
import type {CareerPositionKey} from '../../career-guidance.ts';
import {decodeSeasonWrite, type SeasonWrite} from '../narrative/http.ts';

const object = (value:unknown): value is Record<string,unknown> =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

export type PositionWrite =
  | (Extract<SeasonWrite, {action:'start'}> & {position: CareerPositionKey})
  | Extract<SeasonWrite, {action:'decide'}>;

export function decodePositionWrite(value:unknown): PositionWrite|null {
  if (!object(value)) return null;
  if (value.action === 'start') {
    const keys = ['action','id','position','role','experience','comparisonAuthorized'];
    if (Object.keys(value).length !== keys.length || !keys.every(key => Object.hasOwn(value,key)) ||
      typeof value.position !== 'string' ||
      !(POSITION_TREE_KEYS as readonly string[]).includes(value.position)) return null;
    const {position,...standard} = value;
    const decoded = decodeSeasonWrite(standard);
    return decoded?.action === 'start' ? {...decoded,position:position as CareerPositionKey} : null;
  }
  const decoded = decodeSeasonWrite(value);
  return decoded?.action === 'decide' ? decoded : null;
}
