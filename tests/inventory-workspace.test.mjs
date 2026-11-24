import test from "node:test";
import {parseWorkspace,availableCommands,createInventoryWorkspace} from "../lib/inventory/workspace.mjs";
const org="12345678-1234-1234-1234-123456789abc",loc="87654321-4321-4321-4321-cba987654321",branch="11111111-1111-1111-1111-111111111111";
const location={id:loc,branch_id:branch,name:"Warehouse",can_operate:true,can_approve:false,can_view_cost:false};
const scope={scope:"operations",can_setup:false,locations:[location]};
const access={organization_id:org,scopes:[scope]};
const row={location_id:loc,location_name:"Warehouse",branch_id:branch,asset_count:0,assigned_count:0,stored_count:0,attention_count:0,product_count:1,low_stock_count:1,out_of_stock_count:0,open_purchase_count:0};
const insights={scope:"operations",location_id:loc,read_only:true,as_of:"2026-11-24T12:00:00Z",alert_count:0,alerts:[],transfer_candidates:[],activity_30d:[]};
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
async function fails(fn){let thrown=false;try{await fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("workspace rejects another tenant",async()=>{await fails(()=>parseWorkspace({...access,organization_id:loc},org))});
test("read only users have no write buttons",()=>eq(availableCommands(scope,{...location,can_operate:false}).length,0));
test("operators cannot see purchasing or administration",()=>eq(availableCommands(scope,location).join(","),"stock"));
test("real adapter loads dashboard and filters lot products",async()=>{
 const rpc=async(n,p)=>{
  eq(p.p_org,org);
  if(n==="inventory_workspace")return {data:access};
  if(n==="inventory_dashboard")return {data:[row]};
  if(n==="inventory_insights")return {data:insights};
  if(n==="inventory_lookup")return {data:p.p_kind==="product"?[{id:org,label:"Paper",details:{tracks_lots:false,unit_scale:0}},{id:branch,label:"Milk",details:{tracks_lots:true,unit_scale:3}}]:[]};
  throw Error("unexpected RPC");
 };
 const m=await createInventoryWorkspace(rpc,org).load("operations",loc);
 eq(m.model.totals.product_count,1);eq(m.choices.product.length,2);eq(m.products.find(x=>x.tracksLots).unitScale,3);eq(m.allowedCommands.join(","),"stock");
});
test("revoked location rejects load",async()=>{const rpc=async()=>({data:{organization_id:org,scopes:[]}});await fails(()=>createInventoryWorkspace(rpc,org).load("operations",loc))});
test("wrong location is rejected before command RPC",async()=>{let called=0;const rpc=async()=>{called++;return {data:access}};const result=await createInventoryWorkspace(rpc,org).submit("operations",loc,{kind:"stock",fields:{location_id:branch}},org);eq(result.ok,false);eq(called,1)});
test("write carries request id and receives acknowledgement",async()=>{const rpc=async(n,p)=>{if(n==="inventory_workspace")return {data:access};eq(n,"inventory_submit");eq(p.p_request,org);return {data:{ok:true,event_id:loc}}};eq((await createInventoryWorkspace(rpc,org).submit("operations",loc,{kind:"stock",fields:{location_id:loc}},org)).ok,true)});
