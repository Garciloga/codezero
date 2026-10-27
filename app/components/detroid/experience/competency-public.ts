import type {CanonicalCompetencySnapshot, CompetencyRow, CompetencyView} from './competency-projection.ts';
import {validCanonicalCompetencySnapshot} from './competency-projection.ts';
import {publicViewKind} from './public-view-kind.ts';

/** Public view DTO deliberately excludes evidence source IDs. Counts and
 * reviewed levels were established by the canonical server projection. */
export type PublicCompetencyRow = Omit<CompetencyRow,'sourceRefs'>;
export type PublicCompetencySnapshot = Omit<CanonicalCompetencySnapshot,'competencies'> & {
  competencies: PublicCompetencyRow[];
};
export type PublicCompetencyView =
  | {kind:'loading'|'empty'|'error'|'denied'|'unavailable'}
  | {kind:'ready';source:'authorized_public_competency_view';snapshot:PublicCompetencySnapshot};

const plain=(value:unknown):value is Record<string,unknown>=>value!==null&&
  typeof value==='object'&&!Array.isArray(value)&&Object.getPrototypeOf(value)===Object.prototype;
const exact=(value:Record<string,unknown>,fields:readonly string[])=>
  Object.keys(value).length===fields.length&&fields.every(field=>Object.hasOwn(value,field));
const count=(value:unknown):value is number=>Number.isSafeInteger(value)&&(value as number)>=0;
const validLevel=(value:unknown)=>value===null||(count(value)&&(value as number)>=1&&(value as number)<=4);
const validTarget=(value:unknown)=>value===null||(count(value)&&(value as number)<=4);
const stamp=(value:unknown):value is string=>typeof value==='string'&&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value)&&
  Number.isFinite(Date.parse(value))&&new Date(value).toISOString()===value;
const safeLabel=(value:unknown):value is string=>typeof value==='string'&&
  value.trim().length>0&&value.length<=200;
const ROW_FIELDS=['key','name','validatedLevel','provisionalLevel','evidenceCount',
  'independentCaseCount','coverageState','requiredLevel','lastReviewedAt'] as const;

/** Data-only check; unlike the canonical projection, sourceRefs must not exist. */
export function validPublicCompetencySnapshot(value:unknown):value is PublicCompetencySnapshot{
  if(!plain(value)||!exact(value,['contractVersion','context','profileVersion','readAt','competencies'])||
    value.contractVersion!==1||!plain(value.context)||!exact(value.context,['kind','id'])||
    !(value.context.kind==='individual'&&value.context.id===null||
      value.context.kind==='organization'&&typeof value.context.id==='string'&&value.context.id.trim().length>0)||
    !(value.profileVersion===null||(count(value.profileVersion)&&value.profileVersion>0))||
    !stamp(value.readAt)||!Array.isArray(value.competencies)||value.competencies.length>100)return false;
  const keys=new Set<string>();
  for(const row of value.competencies){
    if(!plain(row)||!exact(row,ROW_FIELDS)||!safeLabel(row.key)||!safeLabel(row.name)||
      keys.has(row.key as string)||!validLevel(row.validatedLevel)||!validLevel(row.provisionalLevel)||
      !validTarget(row.requiredLevel)||!count(row.evidenceCount)||!count(row.independentCaseCount)||
      row.independentCaseCount>row.evidenceCount||
      !['sufficient','pending_review','insufficient'].includes(String(row.coverageState))||
      (row.coverageState==='sufficient')!==(row.validatedLevel!==null)||
      !(row.lastReviewedAt===null||stamp(row.lastReviewedAt))||
      (row.lastReviewedAt!==null&&Date.parse(row.lastReviewedAt as string)>Date.parse(value.readAt)))return false;
    keys.add(row.key as string);
  }
  return true;
}

/** Execute only at the SERVER composition boundary, before RSC serializes
 * client props. Does not grant read permission or certify the source. */
export function redactCompetencyView(view:CompetencyView):PublicCompetencyView{
  const state=publicViewKind(view,['loading','empty','error','denied','unavailable'] as const);
  if(state!=='ready')return {kind:state};
  try{
  const ready=view as Extract<CompetencyView,{kind:'ready'}>;
  if(ready.source!=='authorized_canonical_competency_view'||
     !validCanonicalCompetencySnapshot(ready.snapshot))return {kind:'denied'};
  const source=ready.snapshot;
  const rows:PublicCompetencyRow[]=source.competencies.map(row=>({
    key:row.key,name:row.name,validatedLevel:row.validatedLevel,
    provisionalLevel:row.provisionalLevel,evidenceCount:row.evidenceCount,
    independentCaseCount:row.independentCaseCount,coverageState:row.coverageState,
    requiredLevel:row.requiredLevel,lastReviewedAt:row.lastReviewedAt,
  }));
  const snapshot:PublicCompetencySnapshot={
    contractVersion:1,
    context:source.context.kind==='individual'?{kind:'individual',id:null}:
      {kind:'organization',id:source.context.id},
    profileVersion:source.profileVersion,readAt:source.readAt,competencies:rows,
  };
  return validPublicCompetencySnapshot(snapshot)?
    {kind:'ready',source:'authorized_public_competency_view',snapshot}:{kind:'denied'};
  }catch{return {kind:'denied'};}
}
