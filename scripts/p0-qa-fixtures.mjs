/** Immutable fixture window for disposable SQL QA; never authorizes real discounts. */
export function qaGrantWindow(nowMillis=Date.now()){
 if(!Number.isSafeInteger(nowMillis))throw Error('INVALID_QA_CLOCK');
 const start=nowMillis-60000;
 const end=nowMillis+30*86400000;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end))throw Error('INVALID_QA_CLOCK');
 return Object.freeze({
  startsAt:new Date(start).toISOString(),
  endsAt:new Date(end).toISOString()
 });
}
