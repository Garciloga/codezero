import test from "node:test";
import assert from "node:assert/strict";
import {buildParameters,buildLocationEdit,auditChanges,createSettings} from "../lib/inventory/settings.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
test("parameters are bounded integers",()=>{assert.deepEqual(buildParameters({expiry_alert_days:"45",warranty_alert_days:""}),{expiry_alert_days:45});assert.throws(()=>buildParameters({expiry_alert_days:"0"}));assert.throws(()=>buildParameters({warranty_alert_days:"200"}));assert.throws(()=>buildParameters({}));});
test("location edit rejects same deputy and bad email",()=>{assert.throws(()=>buildLocationEdit({location_id:id(1),responsible_user_id:id(2),deputy_user_id:id(2)}),/distinto/);assert.throws(()=>buildLocationEdit({location_id:id(1),contact_email:"x"}),/Correo/);assert.deepEqual(buildLocationEdit({location_id:id(1),name:" Centro ",active:false}),{location_id:id(1),name:"Centro",active:false});});
test("audit diff shows only changed business fields",()=>{assert.deepEqual(auditChanges({organization_id:"o",can_view:true,can_operate:false},{organization_id:"o",can_view:true,can_operate:true}),[{field:"can_operate",before:false,after:true}]);assert.equal(auditChanges(null,{name:"A"}).length,1);});
test("settings client maps server rules",async()=>{const s=createSettings(async()=>({data:null,error:{code:"23514"}}),id(1),"operations");assert.match((await s.update("location_edit",{},id(2))).message,/existencias/);});
