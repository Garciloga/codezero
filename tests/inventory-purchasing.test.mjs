import test from "node:test";
import assert from "node:assert/strict";
import {moneyToMinor,buildOrder,roundToTerms,createPurchasing} from "../lib/inventory/purchasing.mjs";
const id=n=>`00000000-0000-4000-8000-${String(n).padStart(12,"0")}`;
const products=[{value:id(1),label:"Papel",tracksLots:false,unitScale:0},{value:id(2),label:"Café",tracksLots:true,unitScale:3}];
test("money converts to minor units exactly",()=>{assert.equal(moneyToMinor("12.5"),1250);assert.equal(moneyToMinor("0"),0);assert.equal(moneyToMinor(""),null);assert.throws(()=>moneyToMinor("1.234"));});
test("orders accept many lines with decimal quantities",()=>{
 const o=buildOrder({supplier_id:id(9),location_id:id(8),currency:"MXN",lines:[{product_id:id(1),quantity:"30",unit_cost:"12.50"},{product_id:id(2),quantity:"1.5",unit_cost:""}]},products);
 assert.deepEqual(o.lines,[{product_id:id(1),quantity:30,unit_cost_minor:1250},{product_id:id(2),quantity:1500}]);
});
test("orders reject duplicates, empty orders and bad quantities",()=>{
 const base={supplier_id:id(9),location_id:id(8),currency:"MXN"};
 assert.throws(()=>buildOrder({...base,lines:[]},products),/al menos/);
 assert.throws(()=>buildOrder({...base,lines:[{product_id:id(1),quantity:"1",unit_cost:""},{product_id:id(1),quantity:"2",unit_cost:""}]},products),/ya está/);
 assert.throws(()=>buildOrder({...base,lines:[{product_id:id(1),quantity:"1.5",unit_cost:""}]},products),/Partida 1/);
 assert.throws(()=>buildOrder({...base,supplier_id:"x",lines:[{product_id:id(1),quantity:"1",unit_cost:""}]},products),/proveedor/);
});
test("supplier minimum and pack size round up",()=>{assert.equal(roundToTerms(15,{pack_units:10,minimum_units:20}),20);assert.equal(roundToTerms(21,{pack_units:10,minimum_units:20}),30);assert.equal(roundToTerms(7,null),7);});
test("client maps segregation error and requires confirmation",async()=>{
 const p=createPurchasing(async(n)=>n==="inventory_submit"?{data:null,error:{code:"42501"}}:{data:{ok:true,order_id:id(5)},error:null},id(1));
 assert.match((await p.stage("purchase_approve",{order_id:id(5)},id(6))).message,/otra persona/);
 assert.deepEqual(await p.create({supplier_id:id(9),location_id:id(8),currency:"MXN",lines:[]},id(7)),{ok:true,orderId:id(5)});
 assert.equal((await p.stage("purchase_pay",{},id(6))).ok,false);
});
