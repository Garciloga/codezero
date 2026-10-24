import test from 'node:test';import assert from 'node:assert/strict';import {loadTs} from './helpers/load-typescript.mjs';
const UUID='6f1e2d3c-4b5a-4c6d-8e7f-0a1b2c3d4e5f',KEY='0b8f3f8e-8f7c-4a4b-9a6e-0d5c4b3a2f10';
const xml=`<?xml version="1.0"?><cfdi:Comprobante Version="4.0" TipoDeComprobante="I" SubTotal="100.00" Total="116.00" Moneda="MXN" MetodoPago="PUE" FormaPago="03" Fecha="2026-10-20T10:00:00"><cfdi:Emisor Rfc="PRO010101AB1" Nombre="Proveedor" RegimenFiscal="601"/><cfdi:Receptor Rfc="GAR201001XY2" Nombre="Garciloga" DomicilioFiscalReceptor="06600" RegimenFiscalReceptor="601" UsoCFDI="G03"/><cfdi:Impuestos TotalImpuestosTrasladados="16.00"/><tfd:TimbreFiscalDigital UUID="${UUID}"/></cfdi:Comprobante>`;
function load({session=true,write=true,stored=[],rpcs=[],sat='vigente'}={}){
 const admin={rpc:async(name,args)=>{rpcs.push({name,args});return {data:'11111111-1111-4111-8111-111111111111',error:null}},from:()=>({select:()=>({eq:()=>({maybeSingle:async()=>({data:null,error:null})})})})};
 const mocks={'../../../../../lib/finance-access':{financeSession:async()=>session?{user:{id:'actor'},access:{permissions:new Set(write?['finance.view','finance.write']:['finance.view'])},admin}:null},
  '../../../../../lib/rate-limit':{consumeRateLimit:async()=>({allowed:true})},
  '../../../../../lib/cfdi-server':{querySatStatus:async()=>sat,pacConfig:()=>null,stampWithPac:async()=>{throw Error('never')}},
  '../../../../../lib/finance-documents-server':{storeFinanceDocument:async(...a)=>{stored.push(a);return {id:'d'}}}};
 return {...loadTs('app/api/internal/finance/cfdi/route.ts',mocks),rpcs,stored};
}
const req=(form,origin='https://garciloga.example')=>new Request('https://garciloga.example/api/internal/finance/cfdi',{method:'POST',headers:origin?{origin}:{},body:form});
const receive=()=>{const f=new FormData();f.set('action','receive');f.set('request_key',KEY);f.set('xml',new File([xml],'cfdi.xml',{type:'text/xml'}));return f;};
test('foreign origin and missing finance session rejected before parsing',async()=>{const r=load();assert.equal((await r.POST(req(receive(),'https://evil.example'))).status,403);assert.equal((await load({session:false}).POST(req(receive()))).status,403);assert.equal(r.rpcs.length,0);});
test('received XML registered, stored privately and verified with SAT using derived keys',async()=>{const r=load();const res=await r.POST(req(receive()));assert.equal(res.status,303);assert.match(res.headers.get('location'),/saved=cfdi&sat=vigente/);
 assert.deepEqual(r.rpcs.map(x=>x.args.p_action),['receive','sat_status']);assert.equal(r.rpcs[0].args.p_request,KEY);assert.notEqual(r.rpcs[1].args.p_request,KEY);assert.equal(r.rpcs[0].args.p_payload.total_cents,11600);assert.equal(r.stored.length,1);assert.equal(r.stored[0][2],'cfdi');});
test('non-CFDI file never reaches the database',async()=>{const r=load();const f=receive();f.set('xml',new File(['%PDF-1.7'],'x.xml'));const res=await r.POST(req(f));assert.match(res.headers.get('location'),/error=NOT_CFDI/);assert.equal(r.rpcs.length,0);});
test('stamping refused while PAC is not configured',async()=>{const r=load();const f=new FormData();f.set('action','stamp');f.set('request_key',KEY);f.set('cfdi_id',UUID);const res=await r.POST(req(f));assert.match(res.headers.get('location'),/error=PAC_NOT_CONFIGURED/);assert.equal(r.rpcs.length,0);});
test('PAC adapter: timeout is uncertain, missing UUID is uncertain, success returns UUID',async()=>{const {stampWithPac,pacConfig}=loadTs('lib/cfdi-server.ts');const cfdi=loadTs('lib/cfdi.ts');
 assert.equal(pacConfig({CFDI_PAC_PROVIDER:'facturama',CFDI_PAC_USER:'u',CFDI_PAC_PASSWORD:'p'}),null);const cfg=pacConfig({GARCILOGA_CFDI_STAMPING:'1',CFDI_PAC_PROVIDER:'facturama',CFDI_PAC_USER:'u',CFDI_PAC_PASSWORD:'p'});assert.match(cfg.base,/sandbox/);
 const issuer={rfc:'GAR201001XY2',name:'Garciloga',regime:'601',zip:'06600'};const d=cfdi.buildCfdiDraft(issuer,{receiver_rfc:'XAXX010101000',receiver_name:'PUBLICO EN GENERAL',receiver_regime:'616',receiver_zip:'06600',cfdi_use:'S01',payment_method:'PUE',payment_form:'04',series:null,source_reference:null,concepts:[{product_code:'81112100',description:'Plan',quantity:1,unit_price_cents:24900,iva_rate:0.16}]});
 assert.deepEqual(await stampWithPac(cfg,issuer,d,async()=>{throw Error('timeout')}),{ok:false,uncertain:true,error:'UNCERTAIN_PAC_RESULT'});
 assert.equal((await stampWithPac(cfg,issuer,d,async()=>Response.json({Id:'x'}))).error,'UNCERTAIN_PAC_RESPONSE');
 assert.equal((await stampWithPac(cfg,issuer,d,async()=>Response.json({Message:'RFC inválido'},{status:400}))).uncertain,false);
 assert.deepEqual(await stampWithPac(cfg,issuer,d,async(url,init)=>{assert.equal(url,'https://apisandbox.facturama.mx/3/cfdis');assert.match(init.headers.Authorization,/^Basic /);return Response.json({Id:'pac-1',Complement:{TaxStamp:{Uuid:UUID.toUpperCase()}}})}),{ok:true,fiscal_uuid:UUID,reference:'pac-1'});});
test('SAT client sends SOAP with CDATA expression and fails closed',async()=>{const {querySatStatus}=loadTs('lib/cfdi-server.ts');const r={issuer_rfc:'PRO010101AB1',receiver_rfc:'GAR201001XY2',total_cents:11600,fiscal_uuid:UUID};
 assert.equal(await querySatStatus(r,async(_u,init)=>{assert.match(init.body,/<!\[CDATA\[\?re=PRO010101AB1&rr=GAR201001XY2&tt=116.00&id=/);return new Response('<s:Envelope><a:Estado>Vigente</a:Estado></s:Envelope>')}),'vigente');
 assert.equal(await querySatStatus(r,async()=>new Response('',{status:500})),'error');assert.equal(await querySatStatus(r,async()=>{throw Error()}),'error');});
