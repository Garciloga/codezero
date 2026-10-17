import { IntegrationError } from "./core.mjs";

/**
 * Framework-neutral integration administration API contract.
 * This is NOT a public route. Host router must bind it to an authenticated
 * server endpoint with trusted resolveContext and verifyMutationRequest hooks.
 * Neither principal, tenant ID, cookies nor CSRF tokens may originate from
 * the JSON request body.
 */
const fail=(code,message)=>{throw new IntegrationError(code,message)};
// Explicit public error codes. Never reflect arbitrary connector, database
// or identity provider .code strings: uppercase alone is not a security
// boundary, and an upstream code could contain secret identifiers.
const ERROR_STATUS=Object.freeze({
  UNAUTHORIZED:401,FORBIDDEN:403,INVALID_INPUT:400,
  INVALID_CREDENTIAL_REF:400,SECRET_IN_WORKFLOW:400,
  UNREGISTERED_ACTION:400,UNKNOWN_CONNECTOR:404,
  RATE_LIMITED:429,BUSY:409,RUN_CONFLICT:409,
  VERIFICATION_STALE:409,UNAVAILABLE:503,
});
const JSON_HEADER={"content-type":"application/json; charset=utf-8",
  "cache-control":"no-store","x-content-type-options":"nosniff"};
const ok=(status,payload)=>({status,headers:{...JSON_HEADER},body:JSON.stringify(payload)});
const allowOps={
  overview:"GET",installations:"GET",
  retry:"POST",workflow:"POST",configure:"POST",disable:"POST",
};
const safeObject=value=>value!==null && typeof value==="object" &&
  !Array.isArray(value) &&
  (Object.getPrototypeOf(value)===Object.prototype || Object.getPrototypeOf(value)===null);
const inspect=(obj,depth=0)=>{
  if(depth>12)fail("INVALID_INPUT","input nesting exceeds limit");
  if(obj && typeof obj==="object"){
    for(const [key,val] of Object.entries(obj)){
      if(key==="__proto__"||key==="constructor"||key==="prototype")fail("INVALID_INPUT","unsafe input key");
      inspect(val,depth+1);
    }
  }
};
const parseBody=(raw)=>{
  if(typeof raw!=="string" || Buffer.byteLength(raw,"utf8")>16384)fail("INVALID_INPUT","invalid request size");
  let payload;
  try{payload=JSON.parse(raw);}catch{fail("INVALID_INPUT","invalid JSON payload")}
  if(!safeObject(payload))fail("INVALID_INPUT","JSON object required");
  inspect(payload);
  return payload;
};

export function createIntegrationAdminHttpHandler({
  admin,resolveContext,verifyMutationRequest,
}={}) {
  if(!admin || !["overview","retryRun","upsertWorkflow","installations",
    "configureConnector","disableConnector"].every(x=>typeof admin[x]==="function") ||
    typeof resolveContext!=="function" ||
    typeof verifyMutationRequest!=="function"){
    fail("INVALID_CONFIG","trusted admin and request authorization hooks required");
  }
  return async function handleIntegrationAdminRequest(request) {
    try {
      const method=request?.method, operation=request?.operation;
      if(typeof operation!=="string" || !Object.hasOwn(allowOps,operation))return ok(404,{error:"NOT_FOUND"});
      if(method!==allowOps[operation])return ok(405,{error:"METHOD_NOT_ALLOWED"});
      // Authentication context is resolved on the SERVER from a verified
      // identity session. No client-provided actor is ever accepted as context.
      const context=await resolveContext(request);
      if(!context)fail("UNAUTHORIZED","session missing");
      if(method==="POST"){
        if((await verifyMutationRequest({request,context}))!==true)fail("FORBIDDEN","mutation denied");
        const contentType=request?.contentType;
        if(typeof contentType!=="string"||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(contentType)){
          fail("INVALID_INPUT","JSON request required");
        }
        const body=parseBody(request.rawBody);
        switch(operation){
          case "retry":
            return ok(200,await admin.retryRun(context,body.runId));
          case "workflow":
            return ok(200,await admin.upsertWorkflow(context,body.workflow));
          case "configure":
            return ok(200,await admin.configureConnector(context,{
              connectorId:body.connectorId,secretRef:body.secretRef,
            }));
          case "disable":
            return ok(200,{disabled:await admin.disableConnector(context,body.connectorId)});
        }
      }
      if(operation==="installations")return ok(200,{installations:await admin.installations(context)});
      if(operation==="overview"){
        // Pagination is parsed by trusted host; never use unbounded parameters.
        const params=request?.params??{};
        return ok(200,await admin.overview(context,{
          status:params.status??"all",page:params.page??1,
          pageSize:params.pageSize??25,
        }));
      }
      return ok(404,{error:"NOT_FOUND"});
    }catch(error){
      const candidate=error?.code;
      const code=typeof candidate==="string" &&
        Object.hasOwn(ERROR_STATUS,candidate) ? candidate : "INTERNAL_ERROR";
      // Never return unrecognized upstream codes, raw SQL error text,
      // stack traces, credential references or database details.
      return ok(ERROR_STATUS[code]??500,{error:code});
    }
  };
}
