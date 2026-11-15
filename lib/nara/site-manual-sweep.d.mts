export interface NaraBatchReceipt{
  discovered:number;visited:number;indexed:number;added:number;updated:number;
  unchanged:number;retired:number;failures:number;skipped:number;
  nextOffset:number|null;batchFinished:boolean;
}
export interface NaraSweepCoverage{
  sitemapVerified:boolean;publicPagesDiscovered:number;complete:boolean;
  coveragePercent?:number|null;
}
export interface NaraSweepProgress{
  batches:number;discovered:number;totals:Record<'visited'|'indexed'|'added'|'updated'|'unchanged'|'retired'|'failures'|'skipped',number>;
  nextOffset:number;finished:boolean;lastBatch:NaraBatchReceipt;
}
export declare function runManualSiteSweep(args:{
  syncBatch:(offset:number)=>Promise<NaraBatchReceipt>;
  audit:()=>Promise<NaraSweepCoverage>;
  onProgress?:(value:NaraSweepProgress)=>void;
  maxBatches?:number;startOffset?:number;
}):Promise<NaraSweepProgress&{coverage:NaraSweepCoverage|null;verified:boolean}>;
