import test from "node:test";
import {validateCommand} from "../lib/inventory/commands.mjs";
const id="12345678-1234-1234-1234-123456789abc";
function asset(extra={}){return {tag:" A-1 ",name:"Laptop",category_id:id,location_id:id,...extra}}
function stock(extra={}){return {product_id:id,location_id:id,kind:"consume",quantity:"12",reason:"Uso interno",...extra}}
function fails(fn,word){try{fn()}catch(e){if(e.message.includes(word))return;throw e}throw Error("expected failure")}
function eq(a,b){if(a!==b)throw Error("expected "+b+" got "+a)}
test("normalizes asset fields", ()=>eq(validateCommand("asset",asset()).fields.tag,"A-1"));
test("rejects spoofed tenant", ()=>fails(()=>validateCommand("asset",asset({organization_id:id})),"Campo no permitido"));
test("rejects spoofed actor", ()=>fails(()=>validateCommand("stock",stock({actor_id:id})),"Campo no permitido"));
test("requires manufacturer for serial", ()=>fails(()=>validateCommand("asset",asset({serial:"SN1"})),"Fabricante requerido"));
test("rejects invalid location", ()=>fails(()=>validateCommand("asset",asset({location_id:"bad"})),"identificador inválido"));
test("quantity parses exactly", ()=>eq(validateCommand("stock",stock()).fields.quantity,12));
test("zero quantity denied", ()=>fails(()=>validateCommand("stock",stock({quantity:"0"})),"fuera de rango"));
test("fractional quantity denied", ()=>fails(()=>validateCommand("stock",stock({quantity:"1.5"})),"entero inválido"));
test("unsafe quantity denied", ()=>fails(()=>validateCommand("stock",stock({quantity:"9007199254740993"})),"entero inválido"));
test("adjustments cannot bypass approval form", ()=>fails(()=>validateCommand("stock",stock({kind:"adjust_in"})),"movimiento no permitido"));
test("unknown command rejected", ()=>fails(()=>validateCommand("toString",{}),"Formulario inválido"));
test("product decimal scale bounded", ()=>fails(()=>validateCommand("product",{sku:"X",name:"Paper",category_id:id,unit:"piece",unit_scale:"7",tracks_lots:"false"}),"fuera de rango"));
test("supplier lead days accepts zero", ()=>eq(validateCommand("supplier",{name:"Vendor",lead_days:"0"}).fields.lead_days,0));
test("contact validates email", ()=>fails(()=>validateCommand("contact",{supplier_id:id,name:"Contact",email:"broken",is_primary:"true"}),"correo inválido"));
test("boolean parses false", ()=>eq(validateCommand("product",{sku:"X",name:"Paper",category_id:id,unit:"piece",unit_scale:"0",tracks_lots:"false"}).fields.tracks_lots,false));
