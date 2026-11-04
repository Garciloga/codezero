// Type-only reference: avoid traversing the heavy PRISMA narrative catalogs in the Teams locale scanner.
type TeamDecisionMapSnapshot=import('./detroid/team-decision-map.ts').TeamDecisionMapSnapshot;

/**
 * Read-only cross-attempt summary of ACTUALLY PLAYED, expressly shared PRISMA decisions.
 * Every attempt is an independent causal boundary. No cross-attempt or job-performance
 * causal link is inferred. Callers must pass only snapshots loaded by the consent RPC.
 */
export const POSITION_TRACE_MAX_ATTEMPTS=4;
export const POSITION_TRACE_MAX_NODES=2000;

export type SharedAttemptTraceInput={
 id:string;
 updatedAt:string;
 snapshot:TeamDecisionMapSnapshot;
};
export type RecordedPositionTrace={
 attemptId:string;
 updatedAt:string;
 months:number;
 decisions:number;
 recordedEffects:number;
 deferredEffects:number;
 nodes:ReadonlyArray<{id:string;month:string;sequence:number;title:string;choice:string;effects:number}>;
 effects:ReadonlyArray<{from:string;to:string;fromMonth:string;toMonth:string;deferred:boolean}>;
};
export type RecordedPositionPortfolio={
 attempts:RecordedPositionTrace[];
 totalDecisions:number;
 totalRecordedEffects:number;
 totalDeferredEffects:number;
 distinctRecordedMonths:number;
 truncated:boolean;
};

const ATTEMPT=/^[A-Za-z0-9_-]{1,100}$/;
const MONTH=/^M(?:0[1-9]|[1-9]\d)$/;
const validLabel=(s:string)=>typeof s==='string'&&s.length>0&&s.length<=400;

export function projectRecordedPositionPortfolio(
 rows:readonly SharedAttemptTraceInput[],
 totalSharedAttempts:number,
):RecordedPositionPortfolio{
 if(!Number.isSafeInteger(totalSharedAttempts)||totalSharedAttempts<0||
   rows.length>POSITION_TRACE_MAX_ATTEMPTS||rows.length>totalSharedAttempts)
   throw Error('POSITION_PORTFOLIO_INVALID_SCOPE');
 const usedAttempts=new Set<string>();
 const attempts:RecordedPositionTrace[]=[];
 const distinctMonths=new Set<string>();
 let totalNodes=0;
 for(const row of rows){
   if(!row||typeof row.id!=='string'||!ATTEMPT.test(row.id)||usedAttempts.has(row.id)||
     !Number.isFinite(Date.parse(row.updatedAt))||
     row.snapshot?.source!=='authorized_individual_season_map_v1')
     throw Error('POSITION_PORTFOLIO_NOT_CONSENTED');
   usedAttempts.add(row.id);
   const snapshot=row.snapshot;
   if(!Array.isArray(snapshot.realNodes)||!Array.isArray(snapshot.realEdges)||
     !Array.isArray(snapshot.months)||snapshot.decisions!==snapshot.realNodes.length)
     throw Error('POSITION_PORTFOLIO_INVALID_SNAPSHOT');
   totalNodes+=snapshot.realNodes.length;
   if(totalNodes>POSITION_TRACE_MAX_NODES)throw Error('POSITION_PORTFOLIO_TOO_LARGE');
   const idMap=new Map<string,typeof snapshot.realNodes[number]>();
   for(let i=0;i<snapshot.realNodes.length;i++){
     const n=snapshot.realNodes[i];
     if(!n||!/^r[1-9]\d*$/.test(n.id)||n.sequence!==i+1||idMap.has(n.id)||
       !MONTH.test(n.month)||!snapshot.months.includes(n.month)||
       !validLabel(n.title)||!validLabel(n.choice))
       throw Error('POSITION_PORTFOLIO_INVALID_NODE');
     idMap.set(n.id,n);
   }
   // The map is generated in played order and its months are narrative offsets,
   // not actual Gregorian dates; never label them as calendar months.
   const effects:Array<RecordedPositionTrace['effects'][number]>=[];
   const seen=new Set<string>();
   for(const edge of snapshot.realEdges){
     if(edge.kind!=='observed_cause')continue;
     const from=idMap.get(edge.from),to=idMap.get(edge.to);
     if(!from||!to||from.sequence>=to.sequence)throw Error('POSITION_PORTFOLIO_INVALID_CAUSE');
     const key=edge.from+'|'+edge.to;
     if(seen.has(key))continue;
     seen.add(key);
     effects.push({from:from.id,to:to.id,fromMonth:from.month,toMonth:to.month,
       deferred:from.month!==to.month});
   }
   const incoming=new Map<string,number>();
   for(const e of effects)incoming.set(e.to,(incoming.get(e.to)??0)+1);
   const months=new Set(snapshot.realNodes.map(n=>n.month));
   for(const month of months)distinctMonths.add(row.id+':'+month);
   attempts.push({
     attemptId:row.id,updatedAt:row.updatedAt,months:months.size,
     decisions:snapshot.realNodes.length,recordedEffects:effects.length,
     deferredEffects:effects.filter(e=>e.deferred).length,
     nodes:snapshot.realNodes.map(n=>({
       id:n.id,month:n.month,sequence:n.sequence,title:n.title,choice:n.choice,
       effects:incoming.get(n.id)??0,
     })),effects,
   });
 }
 return {
   attempts,
   totalDecisions:attempts.reduce((n,a)=>n+a.decisions,0),
   totalRecordedEffects:attempts.reduce((n,a)=>n+a.recordedEffects,0),
   totalDeferredEffects:attempts.reduce((n,a)=>n+a.deferredEffects,0),
   distinctRecordedMonths:distinctMonths.size,
   truncated:totalSharedAttempts>rows.length,
 };
}
