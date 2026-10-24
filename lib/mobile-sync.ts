/**
 * PR #220 · M10 Sincronización offline idempotente. El móvil guarda sin conexión una instantánea de su
 * práctica privada (autoevaluaciones, nunca exámenes ni evidencias oficiales) con la revisión de la que
 * partió y un id de mutación. Al volver la red, el servidor manda: si la revisión cambió, conserva sus
 * datos y solo suma las prácticas marcadas sin conexión. Reenviar el mismo id no aplica dos veces.
 */
import {validPracticeProgress,type PracticeProgress} from "./practice-progress.ts";
export const mobileSyncEnabled=(env:Record<string,string|undefined>=process.env)=>env.GARCILOGA_MOBILE_SYNC==="1";
export const validMutationId=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{16,64}$/.test(v);
export type SyncRequest={mutationId:string;kind:"practice_progress";baseRevision:number;progress:PracticeProgress};
export function parseSyncRequest(body:unknown):SyncRequest|null{
 if(!body||typeof body!=="object"||Array.isArray(body))return null;
 const b=body as Record<string,unknown>;
 if(Object.keys(b).sort().join(",")!=="baseRevision,kind,mutationId,progress")return null;
 if(!validMutationId(b.mutationId)||b.kind!=="practice_progress"||!Number.isSafeInteger(b.baseRevision)||(b.baseRevision as number)<0||!validPracticeProgress(b.progress))return null;
 return {mutationId:b.mutationId,kind:"practice_progress",baseRevision:b.baseRevision as number,progress:b.progress};
}
/** Server-first merge: server keeps role, start day and pulse; offline passes and onboarding days are added. */
export function mergeOfflineProgress(server:PracticeProgress,offline:PracticeProgress):PracticeProgress{
 if(server.role!==offline.role)return server; // Different route chosen elsewhere: offline marks don't apply.
 return {...server,passed:[...new Set([...server.passed,...offline.passed])],onboarding:[...new Set([...server.onboarding,...offline.onboarding])].sort((a,b)=>a-b)};
}
/** PostgreSQL raises 40001 when another device saved first (save_private_practice_progress). */
export const isRevisionConflict=(e:{code?:string}|null|undefined)=>e?.code==="40001"||e?.code==="PT409";
