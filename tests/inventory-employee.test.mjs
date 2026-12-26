import test from "node:test";
import assert from "node:assert/strict";
import {reportIncident,buildChecklist} from "../lib/inventory/employee.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const dossier={assets:[{id:id(1),tag:"LAP",name:"Laptop",serial:"SN1",status:"assigned",condition:"good",parent_id:null},{id:id(2),tag:"CHG",name:"Cargador",serial:"SN2",status:"assigned",condition:"good",parent_id:id(1)}],documents:[{asset_id:id(1),asset_tag:"LAP",kind:"delivery",created_at:"2026-11-25",signature_status:"PENDING"}],incidents:[{id:id(9),asset_tag:"LAP",kind:"damage",description:"Pantalla",created_at:"2026-11-25"}]};
test("onboarding checklist lists equipment, accessories and pending responsiva",()=>{
 const c=buildChecklist("onboarding",dossier);
 assert.ok(c.items.some(i=>i.label.includes("Cargador")));assert.equal(c.items.find(i=>i.key==="sign:"+id(1)).detail,"Pendiente de firma");
 assert.equal(c.items.find(i=>i.key==="inc:"+id(9)).status,"attention");
});
test("offboarding checklist requires physical verification and never blocks",()=>{
 const c=buildChecklist("offboarding",dossier);
 assert.equal(c.items.filter(i=>i.key.startsWith("return:")).length,2);assert.match(c.items[0].detail,/verificar físicamente/);
 assert.match(c.note,/no bloquea/);assert.match(c.note,/descuentos/);
 assert.equal(buildChecklist("offboarding",{assets:[],documents:[],incidents:[]}).open,0);
});
test("dossier with cost is rejected",()=>assert.throws(()=>buildChecklist("offboarding",{...dossier,assets:[{...dossier.assets[0],cost:1}]})));
test("incident report validates and maps custody errors",async()=>{
 assert.equal((await reportIncident(async()=>({data:null}),id(1),{asset_id:id(2),kind:"fire",description:"x"},id(3))).ok,false);
 assert.match((await reportIncident(async()=>({data:null,error:{code:"42501"}}),id(1),{asset_id:id(2),kind:"damage",description:"x"},id(3))).message,/tienes asignados/);
 assert.deepEqual(await reportIncident(async(n,a)=>({data:{ok:true,event_id:id(5)},error:null}),id(1),{asset_id:id(2),kind:"loss",description:" x "},id(3)),{ok:true});
});
