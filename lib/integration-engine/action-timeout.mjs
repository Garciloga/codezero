class ActionExecutionError extends Error {
  constructor(code,message) { super(message); this.name="ActionExecutionError"; this.code=code; }
}

/**
 * Execute one cooperative action with a strict wall-clock upper bound.
 * The handler receives an AbortSignal. If it ignores cancellation, the
 * caller still stops awaiting it; the handler must enforce idempotency
 * because a late side effect is possible under at-least-once delivery.
 */
const fail=(code,message)=>{throw new ActionExecutionError(code,message)};
export async function invokeBoundedAction(handler,context,{
  timeoutMs, signal,
}={}) {
  if(typeof handler!=="function" || !Number.isSafeInteger(timeoutMs) ||
     timeoutMs<50 || timeoutMs>120000 ||
     (signal!==undefined && (typeof signal?.addEventListener!=="function" ||
       typeof signal?.removeEventListener!=="function" ||
       typeof signal?.aborted!=="boolean"))) {
    fail("INVALID_CONFIG","invalid action execution limits");
  }
  if(signal?.aborted)fail("ACTION_CANCELLED","worker already cancelled");
  const controller=new AbortController();
  let timer=null,onAbort;
  const cancelled=new Promise((_,reject)=>{
    onAbort=()=>{
      controller.abort();
      reject(Object.assign(new ActionExecutionError("ACTION_CANCELLED","worker action cancelled"),
        {retryable:true}));
    };
    signal?.addEventListener("abort",onAbort,{once:true});
    if(signal?.aborted)onAbort();
  });
  const timedOut=new Promise((_,reject)=>{
    timer=setTimeout(()=>{
      controller.abort();
      reject(Object.assign(new ActionExecutionError("ACTION_TIMEOUT","action exceeded allowed duration"),
        {retryable:true}));
    },timeoutMs);
  });
  try{
    return await Promise.race([
      Promise.resolve().then(()=>{
        if(controller.signal.aborted)fail("ACTION_CANCELLED","worker already cancelled");
        return handler({...context,signal:controller.signal});
      }),
      timedOut,
      cancelled,
    ]);
  } finally {
    if(timer!==null)clearTimeout(timer);
    signal?.removeEventListener("abort",onAbort);
  }
}
