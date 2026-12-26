import test from "node:test";
import { assetCatalog, activeAccessoryLinks, custodyChecklist } from "../lib/inventory/assets.mjs";

function item(id,extra={}){return {tenant:"t",id,tag:id,manufacturer:"Dell",category:"IT",serial:id,...extra}}

function link(id,kind,parent,child,extra={}){return {tenant:"t",id,kind,parent,child,actor:"u",reason:"test",at:"2026-11-24T12:00:00Z",...extra}}

function state(asset,custodian,status="assigned"){return {tenant:"t",asset,custodian,status}}

function eq(a,b){if(a!==b)throw new Error("expected "+b+" got "+a)}

function fails(fn,fragment){try{fn()}catch(e){if(e.message.includes(fragment))return;throw e}throw new Error("expected failure "+fragment)}

test("serial and asset tag normalization", ()=>{const c=assetCatalog("t",[item("a",{tag:"abc",serial:"x12"})]);eq(c.get("a").tag,"ABC");eq(c.get("a").serial,"X12")});
test("duplicate serial rejected", ()=>fails(()=>assetCatalog("t",[item("a",{serial:"X"}),item("b",{serial:"x"})]),"duplicate serial"));
test("duplicate normalized tag rejected", ()=>fails(()=>assetCatalog("t",[item("a",{tag:"x"}),item("b",{tag:"X"})]),"duplicate asset identity"));
test("separate serial for charger and laptop", ()=>{const r=activeAccessoryLinks("t",[item("a"),item("b")],[link("1","attach","a","b")]);eq(r[0].child,"b")});
test("charger cannot attach to two laptops", ()=>fails(()=>activeAccessoryLinks("t",[item("a"),item("b"),item("c")],[link("1","attach","a","b"),link("2","attach","c","b")]),"already linked"));
test("accessory can be detached and reassigned", ()=>{const r=activeAccessoryLinks("t",[item("a"),item("b"),item("c")],[link("1","attach","a","b"),link("2","detach","a","b"),link("3","attach","c","b")]);eq(r[0].parent,"c")});
test("cycle rejected", ()=>fails(()=>activeAccessoryLinks("t",[item("a"),item("b")],[link("1","attach","a","b"),link("2","attach","b","a")]),"cyclic"));
test("cross tenant asset rejected", ()=>fails(()=>assetCatalog("t",[item("a",{tenant:"other"})]),"tenant mismatch"));
test("offboarding finds laptop and assigned charger", ()=>{const r=custodyChecklist("t","e",[item("a"),item("b")],[{parent:"a",child:"b"}],[state("a","e"),state("b","e")]);eq(r.length,2);eq(r[1].status,"return_required")});
test("offboarding flags charger without custody data", ()=>{const r=custodyChecklist("t","e",[item("a"),item("b")],[{parent:"a",child:"b"}],[state("a","e")]);eq(r[1].status,"verify_custody")});
test("offboarding flags charger with another custodian", ()=>{const r=custodyChecklist("t","e",[item("a"),item("b")],[{parent:"a",child:"b"}],[state("a","e"),state("b","f")]);eq(r[1].status,"verify_other_custodian")});
test("offboarding does not request already stored charger", ()=>{const r=custodyChecklist("t","e",[item("a"),item("b")],[{parent:"a",child:"b"}],[state("a","e"),state("b",null,"stored")]);eq(r[1].status,"already_stored")});
test("offboarding rejects cross tenant state", ()=>fails(()=>custodyChecklist("t","e",[item("a")],[],[{...state("a","e"),tenant:"other"}]),"tenant mismatch"));
