/** Read-only QA exit contract. PASS of offline checks is not release approval. */
export function manualGateStatus(results,unresolved){
 if(!Array.isArray(results)||!Array.isArray(unresolved)||
    !results.every(r=>r&&['PASS','FAIL','BLOCKED'].includes(r.status))||
    !unresolved.every(x=>typeof x==='string'&&x.trim()))
  throw Error('INVALID_P0_GATE_EVIDENCE');
 const summary={pass:results.filter(r=>r.status==='PASS').length,
  fail:results.filter(r=>r.status==='FAIL').length,
  blocked:results.filter(r=>r.status==='BLOCKED').length,
  pendingExternal:unresolved.length};
 const exitCode=summary.fail>0?1:summary.blocked>0||summary.pendingExternal>0?2:0;
 return Object.freeze({summary:Object.freeze(summary),exitCode,arrivalEligible:false});
}
