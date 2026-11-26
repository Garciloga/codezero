import test from "node:test";
import assert from "node:assert/strict";
import {FAILURE_STATUSES,buildFailureEntry,logCommandFailure,buildFailureResolution,resolveCommandFailure,readFailurePage,recordFailedSubmit} from "../lib/inventory/command-failures.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
test("failure entry validates request, kind, payload and error code",()=>{
 const e=buildFailureEntry({request_id:id(1),command_kind:" count_submit ",payload:{session_id:id(2),quantity:3},error_code:"23514",error_message:" stock changed "});
 assert.deepEqual(e,{request_id:id(1),command_kind:"count_submit",payload:{session_id:id(2),quantity:3},error_code:"23514",error_message:"stock changed"});
 assert.throws(()=>buildFailureEntry({request_id:"x",command_kind:"stock",payload:{},error_code:"22023"}),/solicitud inválido/);
 assert.throws(()=>buildFailureEntry({request_id:id(1),command_kind:"stock",payload:[1],error_code:"22023"}),/objeto/);
 assert.throws(()=>buildFailureEntry({request_id:id(1),command_kind:"stock",payload:{},error_code:""}),/Código de error/);
 assert.deepEqual(FAILURE_STATUSES,["pending","retrying","dead","resolved"]);
});
test("log sends the original payload (server hashes it) and returns the failure",async()=>{
 const calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});return {data:{ok:true,failure_id:id(7),attempts:2,status:"pending"},error:null}};
 const r=await logCommandFailure(rpc,id(1),{request_id:id(2),command_kind:"dispatch",payload:{product_id:id(3),quantity:1},error_code:"42501"});
 assert.deepEqual(r,{ok:true,failureId:id(7),attempts:2,status:"pending"});
 assert.deepEqual(calls,[{name:"inventory_command_failure_log",args:{p_org:id(1),p_request:id(2),p_command_kind:"dispatch",p_payload:{product_id:id(3),quantity:1},p_error_code:"42501",p_error_message:null}}]);
 const denied=await logCommandFailure(async()=>({data:null,error:{code:"42501"}}),id(1),{request_id:id(2),command_kind:"dispatch",payload:{},error_code:"42501"});
 assert.match(denied.message,/permiso/);
 const invalid=await logCommandFailure(rpc,id(1),{request_id:"bad",command_kind:"dispatch",payload:{},error_code:"42501"});
 assert.equal(invalid.ok,false);
});
test("resolution requires a final status and a note, and maps approval errors",()=>{
 assert.deepEqual(buildFailureResolution({failure_id:id(1),status:"dead",note:" Se abandona "}),{failure_id:id(1),status:"dead",note:"Se abandona"});
 assert.throws(()=>buildFailureResolution({failure_id:id(1),status:"pending",note:"x"}),/resuelto/);
 assert.throws(()=>buildFailureResolution({failure_id:id(1),status:"resolved",note:" "}),/Describe/);
});
test("resolve uses its own request id and rejects without approval",async()=>{
 const calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});return {data:{ok:true},error:null}};
 assert.deepEqual(await resolveCommandFailure(rpc,id(1),{failure_id:id(2),status:"resolved",note:"Atendido por otra vía"},id(3)),{ok:true});
 assert.deepEqual(calls,[{name:"inventory_command_failure_resolve",args:{p_org:id(1),p_request:id(3),p_failure_id:id(2),p_status:"resolved",p_note:"Atendido por otra vía"}}]);
 const denied=await resolveCommandFailure(async()=>({data:null,error:{code:"42501"}}),id(1),{failure_id:id(2),status:"dead",note:"x"},id(3));
 assert.match(denied.message,/aprobación/);
});
test("failure pages carry status, location and cursor and reject bad cursors",async()=>{
 const calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});return {data:{items:[{id:id(4)}],next_cursor:id(4)},error:null}};
 assert.deepEqual(await readFailurePage(rpc,id(1),{status:"pending",locationId:id(2),after:id(3)}),{items:[{id:id(4)}],nextCursor:id(4)});
 assert.deepEqual(calls[0],{name:"inventory_command_failure_page",args:{p_org:id(1),p_location:id(2),p_status:"pending",p_after:id(3),p_limit:50}});
 await assert.rejects(readFailurePage(rpc,id(1),{status:"bogus"}),/inválida/);
 await assert.rejects(readFailurePage(async()=>({data:{items:[{id:id(4)}],next_cursor:id(9)},error:null}),id(1),{}),/inválida/);
});
test("recordFailedSubmit never throws and never hides the original error",async()=>{
 const r=await recordFailedSubmit(async()=>{throw new Error("boom")},id(1),{requestId:id(2),commandKind:"stock",payload:{},error:{code:"22023",message:"bad"}});
 assert.equal(r.ok,false);
 const logged=await recordFailedSubmit(async()=>({data:{ok:true,failure_id:id(7),attempts:1,status:"pending"},error:null}),id(1),{requestId:id(2),commandKind:"stock",payload:{},error:{code:"22023"}});
 assert.equal(logged.ok,true);
});
