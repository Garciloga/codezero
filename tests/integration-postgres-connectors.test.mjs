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
  enabled:true,status:"unverified",last_checked_at:null,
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
      rows.set(tenant_id+"::"+connector_id,{tenant_id,connector_id,secret_ref,enabled,status,last_checked_at});
      return {rows:[{connector_id}]};
    }
    if(sql.includes("AND connector_id=$2")){
      const record=rows.get(args[0]+"::"+args[1]);
      return {rows:record?[record]:[]};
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
