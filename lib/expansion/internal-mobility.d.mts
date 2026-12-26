export const MIN_POSITION_COUNT:number;
export function positionCounts(keys:readonly (string|null)[],min?:number):{key:string;people:number|null}[];
export function mobilityFit(covered:number,considered:number):'no_profile'|'close'|'building'|'far';
