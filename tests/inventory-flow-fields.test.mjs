import test from "node:test";
import {buildFlowCommand} from "../lib/inventory/flow-fields.mjs";
const id="12345678-1234-1234-1234-123456789abc",dest="87654321-4321-4321-4321-cba987654321",base={"locationId":"12345678-1234-1234-1234-123456789abc","canOperate":true,"product":{"id":"12345678-1234-1234-1234-123456789abc","unit_scale":2,"tracks_lots":false},"destinationIds":["87654321-4321-4321-4321-cba987654321"]},row={"id":"12345678-1234-1234-1234-123456789abc","status":"partial","unit_scale":2,"remaining":500,"can_receive":true};
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
function fails(fn){let x=false;try{fn()}catch{x=true}if(!x)throw Error("expected failure")}
test("decimal quantity uses exact base units", ()=>eq(buildFlowCommand("dispatch",base,{destination:dest,quantity:"1.25",reason:"QA"}).fields.quantity,125));
test("reject excess decimal precision", ()=>fails(()=>buildFlowCommand("dispatch",base,{destination:dest,quantity:"1.001",reason:"QA"})));
test("reject same warehouse", ()=>fails(()=>buildFlowCommand("dispatch",base,{destination:id,quantity:"1",reason:"QA"})));
test("reject lot product at creation", ()=>fails(()=>buildFlowCommand("count_open",{...base,product:{...base.product,tracks_lots:true}},{reason:"QA"})));
test("partial receipt respects remaining", ()=>eq(buildFlowCommand("transfer_receive",{...base,row},{quantity:"2.5",reason:"QA"}).fields.quantity,250));
test("reject overreceipt", ()=>fails(()=>buildFlowCommand("transfer_receive",{...base,row},{quantity:"5.01",reason:"QA"})));
test("count accepts zero", ()=>eq(buildFlowCommand("count_submit",{...base,row:{...row,status:"open",can_submit:true}},{quantity:"0"}).fields.quantity,0));
test("approval requires confirmation", ()=>fails(()=>buildFlowCommand("count_approve",{...base,row:{...row,status:"submitted",can_approve:true}},{})));
test("approval uses session only", ()=>eq(Object.keys(buildFlowCommand("count_approve",{...base,row:{...row,status:"submitted",can_approve:true}},{confirm:"true"}).fields).join(","),"session_id"));
