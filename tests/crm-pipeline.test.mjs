import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  crmPipelineFilters, crmPipelineHref,
  CRM_PIPELINE_STAGES, CRM_PIPELINE_TYPES, CRM_PIPELINE_CURRENCIES,
} from "../lib/crm/pipeline-filters.ts";

const org="11111111-1111-4111-8111-111111111111";

test("pipeline filters default to all and zero page",()=>{
  assert.deepEqual(crmPipelineFilters({}),{stage:"all",type:"all",currency:"all",page:0});
  assert.deepEqual(crmPipelineFilters({stage:"won",type:"renewal",currency:"USD",page:"9"}),
    {stage:"won",type:"renewal",currency:"USD",page:9});
  assert.ok(CRM_PIPELINE_STAGES.includes("lost"));
  assert.ok(CRM_PIPELINE_TYPES.includes("expansion"));
  assert.deepEqual(CRM_PIPELINE_CURRENCIES,["all","MXN","USD"]);
});

test("pipeline filters reject injection, extraneous states and pagination abuse",()=>{
  for(const bad of ["pending","ALL","won,loss","won.or.true","%", "won'--",0,["won"]])
    assert.throws(()=>crmPipelineFilters({stage:bad}),String(bad));
  for(const bad of ["paid","subscriptions","lost"])
    assert.throws(()=>crmPipelineFilters({type:bad}),bad);
  for(const bad of ["EUR","mxn","*", "USD,MEX"])
    assert.throws(()=>crmPipelineFilters({currency:bad}),bad);
  for(const bad of ["-1","01","1.0","1e3","10000",1,Infinity])
    assert.throws(()=>crmPipelineFilters({page:bad}),String(bad));
});

test("pipeline href retains tenant, stage, type, currency and numeric page safely",()=>{
  const selected=crmPipelineFilters({stage:"proposal",type:"expansion",currency:"MXN",page:"4"});
  const url=new URL(crmPipelineHref(org,selected),"https://crm.example.test");
  assert.equal(url.pathname,"/crm/pipeline");
  assert.equal(url.searchParams.get("organization_id"),org);
  assert.equal(url.searchParams.get("stage"),"proposal");
  assert.equal(url.searchParams.get("type"),"expansion");
  assert.equal(url.searchParams.get("currency"),"MXN");
  assert.equal(url.searchParams.get("page"),"4");
  const base=crmPipelineHref(org,crmPipelineFilters({}));
  assert.doesNotMatch(base,/stage=|currency=|type=/);
  assert.throws(()=>crmPipelineHref("untrusted-org",selected));
  assert.throws(()=>crmPipelineHref(org,{...selected,page:-1}));
});

test("pipeline page validates identity and tenant before selecting opportunities",()=>{
  const page=readFileSync("app/crm/pipeline/page.tsx","utf8");
  const home=readFileSync("app/crm/page.tsx","utf8");
  assert.match(page,/if\(!workspaceEnabled\(\)\)notFound\(\)/);
  assert.match(page,/if\(!session\.user\.email_confirmed_at\)redirect\("\/dashboard"\)/);
  assert.match(page,/if\(!isUuid\(params\.organization_id\)\)notFound\(\)/);
  assert.match(page,/\.eq\("organization_id",org\)\.eq\("user_id",session\.user\.id\)\.eq\("active",true\)/);
  assert.match(page,/\.eq\("id",org\)\.eq\("active",true\)/);
  assert.match(page,/crmCanRead\(membership\.data\.role\)/);
  assert.match(page,/crmPipelineFilters\(params\)/);
  assert.match(page,/db\.from\("crm_opportunities"\)[\s\S]*?\.eq\("organization_id",org\)/);
  assert.match(home,/href=\{"\/crm\/pipeline\?organization_id="\+encodeURIComponent\(org\)\}/);
  assert.doesNotMatch(page,/service_role|SUPABASE_SECRET_KEY/);
});

test("pipeline listing applies only exact enum filters and a 50-row lookahead",()=>{
  const page=readFileSync("app/crm/pipeline/page.tsx","utf8");
  assert.match(page,/if\(filters\.stage!=="all"\)query\.eq\("stage",filters\.stage\)/);
  assert.match(page,/if\(filters\.type!=="all"\)query\.eq\("opportunity_type",filters\.type\)/);
  assert.match(page,/if\(filters\.currency!=="all"\)query\.eq\("currency",filters\.currency\)/);
  assert.match(page,/\.order\("created_at",\{ascending:false\}\)\s*\.order\("id",\{ascending:false\}\)\.range\(offset,offset\+PAGE_SIZE\)/);
  assert.match(page,/const hasNext=filters\.page<9999&&\(result\.data\?\.length\?\?0\)>PAGE_SIZE/);
  assert.match(page,/const records=\(result\.data\?\?\[\]\)\.slice\(0,PAGE_SIZE\)/);
  assert.match(page,/\.eq\("organization_id",org\)\.in\("id",accountIds\)\.limit\(PAGE_SIZE\)/);
  assert.match(page,/crmPipelineHref\(org,\{\.\.\.filters,page:filters\.page\+1\}\)/);
  assert.doesNotMatch(page,/\.or\(|\.filter\(|\.rpc\(|\.insert\(|\.update\(|\.delete\(/);
});

test("disposable SQL gate exercises tenant isolation and supported currencies",()=>{
  const sql=readFileSync("scripts/crm-db-check.mjs","utf8");
  assert.match(sql,/pipeline filters isolate stage, business type and currency per tenant/);
  assert.match(sql,/CRM opportunity currency constraints reject unsupported ISO codes/);
  assert.match(sql,/opportunity_type='renewal' and currency='MXN'/);
  assert.match(sql,/opportunity_type='new_business' and currency='USD'/);
  assert.match(sql,/await actingAs\(uid\(4\),\(\)=>db\.query/);
});
