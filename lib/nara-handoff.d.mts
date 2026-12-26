import type {NaraCaseSummary} from './nara-case-summary.mjs';
export type NaraHandoffResult = Readonly<{ok:boolean;reason:'invalid'|'sensitive'|'unavailable'|null}>;
export declare function stageNaraTicketHandoff(
 storage:Pick<Storage,'getItem'|'setItem'|'removeItem'>,
 userId:string|null,summary:NaraCaseSummary|null,now:number
):NaraHandoffResult;
