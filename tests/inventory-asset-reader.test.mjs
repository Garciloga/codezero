import test from "node:test";
import {createAssetReader} from "../lib/inventory/asset-reader.mjs";
const id="12345678-1234-1234-1234-123456789abc";
const item=(extra={})=>({id,tag:"A1",name:"Laptop",status:"assigned",condition:"good",accessories:[],...extra});
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
async function fails(fn){let thrown=false;try{await fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("private list request is scoped to organization and current user", async()=>{const reader=createAssetReader(async(n,p)=>{eq(n,"inventory_asset_read");eq(p.p_org,id);eq(p.p_mode,"mine");eq(p.p_employee,null);return {data:[item()]}},id);eq((await reader.mine()).items.length,1)});
test("private response rejects unexpected cost", async()=>{const reader=createAssetReader(async()=>({data:[item({cost:1})]}),id);await fails(()=>reader.mine())});
test("page cursor returned on full page", async()=>{const reader=createAssetReader(async()=>({data:[item()]}),id);eq((await reader.mine({limit:1})).nextCursor,id)});
test("invalid detail id never calls backend", async()=>{let called=false;const reader=createAssetReader(async()=>{called=true;return {data:null}},id);await fails(()=>reader.detail("bad"));eq(called,false)});
test("checklist preserves return status", async()=>{const reader=createAssetReader(async(n,p)=>{eq(p.p_employee,id);return {data:[item({return_status:"return_required"})]}},id);eq((await reader.offboarding(id)).items[0].return_status,"return_required")});
test("errors fail closed", async()=>{const reader=createAssetReader(async()=>({error:{message:"private"}}),id);await fails(()=>reader.mine())});
