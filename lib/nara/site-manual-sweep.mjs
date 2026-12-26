/**
 * Owner-initiated browser orchestration of the existing bounded (five-page)
 * QA sync. This module never reads a cookie, uses a privileged key, creates
 * a timer, or starts a server background job. The caller must supply an
 * authenticated same-origin API action and an independent coverage audit.
 */
export async function runManualSiteSweep({
  syncBatch,audit,onProgress=()=>{},maxBatches=9,startOffset=0
}={}){
  if(typeof syncBatch!=='function'||typeof audit!=='function'||
    typeof onProgress!=='function'||!Number.isSafeInteger(maxBatches)||
    maxBatches<1||maxBatches>9||!Number.isSafeInteger(startOffset)||
    startOffset<0||startOffset>1000)throw Error('INVALID_SITE_SWEEP_OPTIONS');
  let offset=startOffset,discovered=null,batches=0,finished=false,lastBatch=null;
  const totals={visited:0,indexed:0,added:0,updated:0,unchanged:0,retired:0,failures:0,skipped:0};
  while(batches<maxBatches){
    const receipt=await syncBatch(offset);
    if(!receipt||!Number.isSafeInteger(receipt.discovered)||
       receipt.discovered<1||receipt.discovered>1000||
       (discovered!==null&&discovered!==receipt.discovered))
      throw Error('SITE_SWEEP_SITEMAP_CHANGED_OR_INVALID');
    discovered=receipt.discovered;
    const next=receipt.nextOffset;
    if(next!==null&&(!Number.isSafeInteger(next)||next<=offset||
       next>discovered||next-offset>5))
      throw Error('SITE_SWEEP_INVALID_CURSOR');
    if(next===null&&receipt.batchFinished!==true)
      throw Error('SITE_SWEEP_UNCONFIRMED_LAST_BATCH');
    for(const key of Object.keys(totals)){
      const value=receipt[key];
      if(!Number.isSafeInteger(value)||value<0||
         (key!=='visited'&&key!=='indexed'&&value>5)||
         (key==='visited'&&value>5))
        throw Error('SITE_SWEEP_INVALID_COUNTS');
      totals[key]+=value;
    }
    if(receipt.indexed>receipt.visited)
      throw Error('SITE_SWEEP_INVALID_COUNTS');
    lastBatch=receipt;batches++;
    finished=next===null;
    offset=finished?0:next;
    onProgress({batches,discovered,totals:{...totals},nextOffset:offset,finished,lastBatch:receipt});
    if(finished)break;
  }
  // An audit is evidence only after the last sitemap batch was attempted;
  // errors/skipped pages must never be represented as a complete import.
  let coverage=null;
  if(finished){
    coverage=await audit();
    if(!coverage||coverage.sitemapVerified!==true||
       coverage.publicPagesDiscovered!==discovered||
       typeof coverage.complete!=='boolean')
      throw Error('SITE_SWEEP_AUDIT_UNAVAILABLE');
  }
  return {
    batches,discovered,totals,finished,nextOffset:offset,lastBatch,coverage,
    verified:finished&&totals.failures===0&&totals.skipped===0&&
      coverage?.complete===true
  };
}
