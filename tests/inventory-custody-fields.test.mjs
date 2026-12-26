import test from "node:test";
import {buildCustodyCommand} from "../lib/inventory/custody-fields.mjs";
const id="12345678-1234-1234-1234-123456789abc",member="87654321-4321-4321-4321-cba987654321",stored={"id":"12345678-1234-1234-1234-123456789abc","version":3,"status":"stored","condition":"good","can_assign":true,"can_return":false,"custodian_id":null},assigned={"id":"12345678-1234-1234-1234-123456789abc","version":3,"status":"assigned","condition":"good","can_assign":false,"can_return":true,"custodian_id":"87654321-4321-4321-4321-cba987654321"};
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
function fails(fn){let x=false;try{fn()}catch{x=true}if(!x)throw Error("expected failure")}
test("assignment takes version from snapshot", ()=>eq(buildCustodyCommand(stored,id,"assign",{member,reason:"QA",version:99}).fields.expected_version,3));
test("return uses actual custodian", ()=>eq(buildCustodyCommand(assigned,id,"return",{member:id,condition:"good",reason:"QA"}).fields.custodian_id,member));
test("maintenance blocks assignment", ()=>fails(()=>buildCustodyCommand({...stored,condition:"maintenance"},id,"assign",{member,reason:"QA"})));
test("loan must have future deadline", ()=>fails(()=>buildCustodyCommand(stored,id,"loan",{member,reason:"QA",due_at:"2000-01-01"})));
test("loan emits ISO deadline", ()=>eq(buildCustodyCommand(stored,id,"loan",{member,reason:"QA",due_at:"2099-01-01T00:00:00Z"}).fields.due_at,"2099-01-01T00:00:00.000Z"));
test("return condition mandatory", ()=>fails(()=>buildCustodyCommand(assigned,id,"return",{reason:"QA"})));
