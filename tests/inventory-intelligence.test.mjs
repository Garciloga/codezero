import test from "node:test";
import {summarizeInventoryInsights} from "../lib/inventory/intelligence.mjs";
const base={"scope":"operations","location_id":"a","read_only":true,"as_of":"2026-11-24T12:00:00Z","alert_count":0,"alerts":[],"transfer_candidates":[],"activity_30d":[]};
const candidate=(extra={})=>({product_id:"p",name:"Paper",source_id:"b",source_name:"Warehouse B",quantity:20,unit_scale:0,...extra});
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
function fails(fn){let thrown=false;try{fn()}catch{thrown=true}if(!thrown)throw Error("expected failure")}
test("empty intelligence stays empty", ()=>eq(summarizeInventoryInsights(base,"operations","a").alertCount,0));
test("scope mismatch rejected", ()=>fails(()=>summarizeInventoryInsights(base,"assets","a")));
test("location mismatch rejected", ()=>fails(()=>summarizeInventoryInsights(base,"operations","b")));
test("transfer alternatives grouped without summing", ()=>{const m=summarizeInventoryInsights({...base,transfer_candidates:[candidate(),candidate({source_id:"c",quantity:12})]},"operations","a");eq(m.transferAlternatives.length,1);eq(m.transferAlternatives[0].options.length,2);eq(m.transferAlternatives[0].options[0].quantity,20)});
test("self transfer rejected", ()=>fails(()=>summarizeInventoryInsights({...base,transfer_candidates:[candidate({source_id:"a"})]},"operations","a")));
test("truncated result disclosed", ()=>eq(summarizeInventoryInsights({...base,alert_count:201},"operations","a").hasMoreAlerts,true));
test("invalid alert rejected", ()=>fails(()=>summarizeInventoryInsights({...base,alert_count:1,alerts:[{kind:"unknown",priority:1,entity_id:"x",name:"test",facts:{}}]},"operations","a")));
test("asset alert in operations rejected", ()=>fails(()=>summarizeInventoryInsights({...base,alert_count:1,alerts:[{kind:"overdue_loan",priority:1,entity_id:"x",name:"test",facts:{}}]},"operations","a")));
