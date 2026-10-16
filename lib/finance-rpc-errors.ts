/** Client-safe financial RPC error classifier. Never leak database internals. */
export function financeRpcFailure(error:{code?:string}|null|undefined):Response|null{
 if(!error)return null;
 if(error.code==='23505')
   return Response.json({error:'IDEMPOTENCY_CONFLICT'},{status:409});
 if(error.code==='22023'||error.code==='23514')
   return Response.json({error:'FINANCE_OPERATION_REJECTED'},{status:409});
 // Permission, schema, timeouts and unexpected server errors must not pose as user conflicts.
 return Response.json({error:'FINANCE_SERVICE_UNAVAILABLE'},{status:503});
}
