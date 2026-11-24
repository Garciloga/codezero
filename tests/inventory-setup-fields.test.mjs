import test from "node:test";
import {setupFields} from "../lib/inventory/setup-fields.mjs";
const id="12345678-1234-1234-1234-123456789abc",location={"branch_id":"12345678-1234-1234-1234-123456789abc","code":" wh ","name":"Almacén","kind":"warehouse"},policy={"location_id":"12345678-1234-1234-1234-123456789abc","product_id":"12345678-1234-1234-1234-123456789abc","minimum_units":"10","target_units":"30","safety_units":"5","lead_days":"3"},grant={"location_id":"12345678-1234-1234-1234-123456789abc","user_id":"12345678-1234-1234-1234-123456789abc","can_view":"true","can_operate":"true","can_approve":"false","can_view_cost":"false"};
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
function fails(fn){let thrown=false;try{fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("initial warehouse normalizes code", ()=>eq(setupFields("location",location).code,"WH"));
test("zone needs parent", ()=>fails(()=>setupFields("location",{...location,kind:"zone"})));
test("root rejects parent", ()=>fails(()=>setupFields("location",{...location,parent_id:id})));
test("grant needs explicit flags", ()=>fails(()=>setupFields("grant",{...grant,can_approve:""})));
test("grant view dependency", ()=>fails(()=>setupFields("grant",{...grant,can_view:"false"})));
test("valid reorder parses integers", ()=>eq(setupFields("reorder",policy).target_units,30));
test("invalid reorder target rejected", ()=>fails(()=>setupFields("reorder",{...policy,target_units:"1"})));
test("category trims", ()=>eq(setupFields("category",{name:" Tecnología "}).name,"Tecnología"));
