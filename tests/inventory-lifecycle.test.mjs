import test from "node:test";
import assert from "node:assert/strict";
import {buildLifecycleCommand,submitLifecycle,readIncidents,readQueue} from "../lib/inventory/lifecycle.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
test("maintenance schedule sends only server-allowed fields",()=>{
 const c=buildLifecycleCommand("maintenance_schedule",{asset_id:id(1),responsible_id:id(2),kind:"preventive",scheduled_at:"2030-01-01T10:00",description:" Limpieza ",organization_id:id(9)});
 assert.deepEqual(Object.keys(c.fields).sort(),["asset_id","description","kind","responsible_id","scheduled_at"]);assert.equal(c.fields.description,"Limpieza");
});
test("incident queues carry their authorization scope, cursor, and search to the server",async()=>{
 const row={id:id(6),asset_name:"Equipo"};
 const calls=[];
 const rpc=async(name,args)=>{calls.push({name,args});return {data:{items:[row],next_cursor:row.id}}};
 assert.deepEqual(await readQueue(rpc,id(1),id(2),"assets","incidents",id(5)," equipo "),{items:[row],nextCursor:row.id});
 await readIncidents(rpc,id(1),null);
 assert.deepEqual(calls,[
  {name:"inventory_incident_page",args:{p_org:id(1),p_location:id(2),p_mine:false,p_after:id(5),p_search:"equipo",p_limit:50}},
  {name:"inventory_incident_page",args:{p_org:id(1),p_location:null,p_mine:true,p_after:null,p_search:"",p_limit:50}},
 ]);
 await assert.rejects(readIncidents(async()=>({data:{items:[row],next_cursor:id(7)}}),id(1),null),/inválida/);
});
test("invalid lifecycle input is rejected before sending",()=>{
 assert.throws(()=>buildLifecycleCommand("maintenance_schedule",{asset_id:id(1),responsible_id:id(2),kind:"magic",scheduled_at:"2030-01-01",description:"x"}),/tipo/);
 assert.throws(()=>buildLifecycleCommand("maintenance_complete",{job_id:id(1),outcome:"ok",condition:"lost"}),/condición/);
 assert.throws(()=>buildLifecycleCommand("retirement_request",{asset_id:id(1),disposition:"burn",reason:"x"}),/destino/);
 assert.throws(()=>buildLifecycleCommand("retirement_approve",{retirement_id:id(1),reason:" "}),/motivo/);
 assert.throws(()=>buildLifecycleCommand("release",{reservation_id:id(1),quantity:1.5,reason:"x"}),/Cantidad/);
 assert.throws(()=>buildLifecycleCommand("loan",{}),/no disponible/);
});
test("submit requires server confirmation and maps segregation errors",async()=>{
 const ok=await submitLifecycle(async()=>({data:{ok:true,event_id:id(5),reference_id:id(6)},error:null}),id(1),buildLifecycleCommand("retirement_cancel",{retirement_id:id(2),reason:"x"}),id(3));
 assert.deepEqual(ok,{ok:true,eventId:id(5),referenceId:id(6)});
 const denied=await submitLifecycle(async()=>({data:null,error:{code:"42501"}}),id(1),buildLifecycleCommand("retirement_approve",{retirement_id:id(2),reason:"x"}),id(3));
 assert.match(denied.message,/persona distinta/);
 assert.equal((await submitLifecycle(async()=>({data:{ok:true},error:null}),id(1),buildLifecycleCommand("retirement_cancel",{retirement_id:id(2),reason:"x"}),id(3))).ok,false);
});
test("queues use the right RPC and validate rows",async()=>{
 const calls=[];const rpc=async(n,a)=>{calls.push(n);return {data:[{id:id(1)}],error:null}};
 await readQueue(rpc,id(1),id(2),"assets","retirements");await readQueue(rpc,id(1),id(2),"assets","maintenance");
 assert.deepEqual(calls,["inventory_asset_admin_read","inventory_lifecycle_read"]);
 await assert.rejects(readQueue(async()=>({data:[{id:"x"}],error:null}),id(1),id(2),"assets","loans"));
});
