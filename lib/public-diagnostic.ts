/**
 * Public starting-point self-assessment (SUG-43 teaser).
 * It is a self-rating, not a test: it reuses only the published level titles, so it
 * exposes no exam questions or answers, stores nothing and never unlocks levels.
 * Off unless CODEZERO_PUBLIC_DIAGNOSTIC=1.
 */
export function publicDiagnosticEnabled(env:Record<string,string|undefined>=process.env){return env.CODEZERO_PUBLIC_DIAGNOSTIC==='1';}

export const DIAGNOSTIC_STAGE_SIZE=3;
/** 0 not done yet · 1 done with help · 2 done independently · 3 can teach it */
export const DIAGNOSTIC_RATINGS=[0,1,2,3] as const;
export type DiagnosticRating=typeof DIAGNOSTIC_RATINGS[number];
export type DiagnosticStatus='strong'|'reinforce'|'new';
export type DiagnosticStage={index:number;from:number;to:number;levels:{number:number;title:string}[]};
export type DiagnosticResult={focusLevel:number|null;stages:{index:number;status:DiagnosticStatus}[]};

export function diagnosticStages(levels:{number:number;title:string}[]):DiagnosticStage[]{
 const ordered=[...levels].sort((a,b)=>a.number-b.number),stages:DiagnosticStage[]=[];
 for(let i=0;i<ordered.length;i+=DIAGNOSTIC_STAGE_SIZE){const group=ordered.slice(i,i+DIAGNOSTIC_STAGE_SIZE);stages.push({index:stages.length,from:group[0].number,to:group[group.length-1].number,levels:group});}
 return stages;
}

const statusOf=(rating:DiagnosticRating):DiagnosticStatus=>rating>=2?'strong':rating===1?'reinforce':'new';

/** Programs run in order, so the focus is the first stage the person cannot yet do alone. */
export function diagnosticResult(stages:DiagnosticStage[],ratings:readonly number[]):DiagnosticResult{
 if(ratings.length!==stages.length||ratings.some(r=>!DIAGNOSTIC_RATINGS.includes(r as DiagnosticRating)))throw Error('INVALID_RATINGS');
 const first=stages.find((_,i)=>ratings[i]<2);
 return {focusLevel:first?first.from:null,stages:stages.map((s,i)=>({index:s.index,status:statusOf(ratings[i] as DiagnosticRating)}))};
}
