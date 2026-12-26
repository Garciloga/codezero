import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresConnectorStore } from "../lib/integration-engine/postgres-connectors.mjs";
import { createConnectorManager,createConnectorRegistry } from "../lib/integration-engine/catalog.mjs";

const definitions=[
  {id:"mock",label:"Mock",kind:"simulated",auth:"none",triggers:[],actions:[]},
  {id:"external-demo",label:"External test",kind:"external",auth:"api_key",triggers:[],actions:[]},
];
const fixtures=()=>({
  tenant_id:"org-a",connector_id:"external-demo",secret_ref:"vault-ref",
  enabled:true,status:"unverified",last_checked_at:null,generation:0,
});

test("connector SQL isolates tenants and parameterizes every identifier", async()=>{
  const queries=[];
  const db={async query(sql,args){queries.push({sql,args});
    if(sql.includes("SELECT tenant_id"))return {rows:[fixtures()]};
    return {rows:[{connector_id:"external-demo"}]};
  }};
  const store=createPostgresConnectorStore(db);
  await store.put({tenantId:"org-a",connectorId:"external-demo",secretRef:"vault-ref",
    enabled:true,status:"unverified",lastCheckedAt:null});
  assert.equal((await store.get("org-a","external-demo")).connectorId,"external-demo");
  assert.equal((await store.list("org-a"))[0].secretRef,"vault-ref");
  assert.ok(queries.every(q=>!q.sql.includes("org-a")&&!q.sql.includes("vault-ref")));
  assert.ok(queries.some(q=>q.sql.includes("ON CONFLICT (tenant_id,connector_id)")));
  assert.deepEqual(queries[0].args.slice(0,3),["org-a","external-demo","vault-ref"]);
  assert.deepEqual(queries[2].args,["org-a"]);
});

test("connector adapter rejects raw secrets, bad tenants and invalid states",async()=>{
  const db={query:async()=>({rows:[]})};
  const store=createPostgresConnectorStore(db);
  await assert.rejects(store.put({tenantId:"org-a",connectorId:"external-demo",
    secretRef:"sk_live_123 with spaces",enabled:true,status:"verified"}),{code:"INVALID_INPUT"});
  await assert.rejects(store.put({tenantId:"org-a",connectorId:"external-demo",
    enabled:true,status:"invented"}),{code:"INVALID_INPUT"});
  await assert.rejects(store.list("../tenant"),{code:"INVALID_INPUT"});
});

test("connector manager works through durable adapter without granting cross-tenant visibility",async()=>{
  const rows=new Map();
  const db={async query(sql,args){
    if(sql.includes("INSERT INTO")) {
      const [tenant_id,connector_id,secret_ref,enabled,status,last_checked_at]=args;
      const key=tenant_id+"::"+connector_id,prior=rows.get(key);
      rows.set(key,{tenant_id,connector_id,secret_ref,enabled,status,last_checked_at,
        generation:prior ? prior.generation+1 : 0});
      return {rows:[{connector_id}]};
    }
    if(sql.includes("UPDATE garciloga_integrations.connector_installations")) {
      const key=args[0]+"::"+args[1],record=rows.get(key);
      if(!record)return {rows:[]};
      if(sql.includes("generation=$3::bigint")) {
        if(!record.enabled || record.generation!==args[2])return {rows:[]};
        Object.assign(record,{status:args[3],last_checked_at:args[4],
          generation:record.generation+1});
      }else{
        Object.assign(record,{enabled:false,status:"disabled",generation:record.generation+1});
      }
      return {rows:[{connector_id:record.connector_id}]};
    }
    if(sql.includes("AND connector_id=$2")){
      const record=rows.get(args[0]+"::"+args[1]);
      return {rows:record?[{...record}]:[]};
    }
    return {rows:[...rows.values()].filter(r=>r.tenant_id===args[0])};
  }};
  const manager=createConnectorManager({registry:createConnectorRegistry(definitions),
    store:createPostgresConnectorStore(db),
    authorize:({actor,tenantId,permission})=>actor.tenantId===tenantId && actor.permissions.includes(permission),
    verifyExternal:async()=>({verified:true}),
  });
  const actor={tenantId:"org-a",permissions:["integrations:read","integrations:manage"]};
  assert.equal((await manager.configure({tenantId:"org-a",connectorId:"external-demo",secretRef:"vault-ref"},actor)).status,"unverified");
  assert.equal((await manager.verify("org-a","external-demo",actor)).status,"verified");
  assert.equal((await manager.listInstallations("org-a",actor))[0].secretRef,"(managed reference)");
  await assert.rejects(manager.listInstallations("org-b",actor),{code:"FORBIDDEN"});
  assert.equal((await manager.listInstallations("org-a",actor))[0].status,"verified");
});

test("durable connector CAS fences stale verifier and parameterizes tenant/generation",async()=>{
  const calls=[];
  const db={query:async(sql,args)=>{
    calls.push({sql,args});
    return {rows:sql.includes("UPDATE") ? [] : [fixtures()]};
  }};
  const store=createPostgresConnectorStore(db);
  const ok=await store.finishVerification("org-a","external-demo",0,true,
    "2026-10-16T00:00:00.000Z");
  assert.equal(ok,false);
  const cas=calls[0];
  assert.ok(cas.sql.includes("generation=$3::bigint AND enabled=true"));
  assert.ok(cas.sql.includes("generation=generation+1"));
  assert.ok(!cas.sql.includes("org-a"));
  assert.deepEqual(cas.args.slice(0,4),["org-a","external-demo",0,"verified"]);
  await assert.rejects(store.finishVerification("org-a","external-demo",-1,true,
    "2026-10-16T00:00:00Z"),{code:"INVALID_INPUT"});
  await store.disable("org-a","external-demo");
  assert.ok(calls.at(-1).sql.includes("generation=generation+1"));
  assert.deepEqual(calls.at(-1).args,["org-a","external-demo"]);
});
