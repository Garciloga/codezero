import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crmSearchTerm, crmSearchPattern, crmSearchPage, crmSearchHref, crmLifecycleFilter, crmLeadStatusFilter, CRM_SEARCH_LIFECYCLES, CRM_SEARCH_LEAD_STATUSES } from "../lib/crm/search.ts";

test("search normalizes bounded company names and uses literal-term pattern",()=>{
  assert.equal(crmSearchTerm("  Álamo y Compañía  "),"Álamo y Compañía");
  assert.equal(crmSearchPattern("Acme S.A."),"%Acme S.A.%");
  assert.equal(crmSearchTerm("O'Reilly & Asociados"),"O'Reilly & Asociados");
  assert.equal(crmSearchTerm("Empresa (Norte)"),"Empresa (Norte)");
});

test("caller cannot insert LIKE wildcards or query syntax into a search",()=>{
  for(const term of ["%","_","*","foo%","foo_bar","foo\\bar","a,b","a:b","a;DROP","x\u202Eevil","   ","a","x".repeat(81)]) {
    assert.throws(()=>crmSearchTerm(term),String(term));
  }
  assert.throws(()=>crmSearchTerm(null));
  assert.throws(()=>crmSearchTerm(["empresa"]));
});

test("pagination rejects negatives, non-decimal values and unsafe ranges",()=>{
  assert.equal(crmSearchPage(undefined),0);
  assert.equal(crmSearchPage(""),0);
  assert.equal(crmSearchPage("0"),0);
  assert.equal(crmSearchPage("9999"),9999);
  for(const page of ["-1","01","10000","1.1","foo","1e3",1,Infinity]) {
    assert.throws(()=>crmSearchPage(page));
  }
});

test("search href preserves exact tenant, term and page through URL encoding",()=>{
  const org="11111111-1111-4111-8111-111111111111";
  const link=crmSearchHref(org,"O'Reilly & Asociados",4);
  const parsed=new URL(link,"https://crm.example.test");
  assert.equal(parsed.pathname,"/crm/search");
  assert.equal(parsed.searchParams.get("organization_id"),org);
  assert.equal(parsed.searchParams.get("q"),"O'Reilly & Asociados");
  assert.equal(parsed.searchParams.get("page"),"4");
  assert.throws(()=>crmSearchHref(org,"%",4));
});

test("search page checks identity and membership before querying both CRM tables",()=>{
  const page=readFileSync("app/crm/search/page.tsx","utf8");
  const home=readFileSync("app/crm/page.tsx","utf8");
  assert.match(page,/if \(!workspaceEnabled\(\)\) notFound\(\)/);
  assert.match(page,/if \(!session\.user\.email_confirmed_at\) redirect\("\/dashboard"\)/);
  assert.match(page,/if \(!isUuid\(params\.organization_id\)\) notFound\(\)/);
  assert.match(page,/crmCanRead\(membership\.data\.role\)/);
  assert.match(page,/\.eq\("user_id",session\.user\.id\)\.eq\("active",true\)/);
  assert.match(page,/\.eq\("id",org\)\.eq\("active",true\)/);
  assert.match(home,/form action="\/crm\/search" method="get"/);
  for(const table of ["crm_accounts","crm_leads"]) {
    assert.match(page,new RegExp('from\\("'+table+'"\\)\\s*[\\s\\S]*?\\.eq\\("organization_id",org\\)'));
  }
  assert.match(page,/\.range\(offset,offset\+PAGE_SIZE\)/);
  assert.match(page,/\.slice\(0,PAGE_SIZE\)/);
  assert.match(page,/const PAGE_SIZE = 50/);
  assert.doesNotMatch(page,/service_role|SUPABASE_SECRET_KEY/);
});

test("account detail requires the selected organization and the same authorized account",()=>{
  const detail=readFileSync("app/crm/account/[accountId]/page.tsx","utf8");
  const search=readFileSync("app/crm/search/page.tsx","utf8");
  assert.match(detail,/if\(!isUuid\(route\.accountId\)\|\|!isUuid\(query\.organization_id\)\) notFound\(\)/);
  assert.match(detail,/crmCanRead\(member\.data\.role\)/);
  assert.match(detail,/\.eq\("user_id",session\.user\.id\)\.eq\("active",true\)/);
  assert.match(detail,/\.eq\("organization_id",org\)\.eq\("id",accountId\)\.maybeSingle\(\)/);
  assert.match(detail,/if\(!account\) notFound\(\)/);
  assert.ok(search.includes('"/crm/account/"+encodeURIComponent(a.id)+"?organization_id="+encodeURIComponent(org)'));
  for(const table of [
    "crm_contacts","crm_opportunities","crm_tasks","crm_success_plans",
    "crm_activities","crm_onboarding_milestones","crm_account_signals",
    "crm_account_evidence","crm_onboarding_summary"
  ]) {
    const source=detail.split('db.from("'+table+'")')[1];
    assert.ok(source,"Missing scoped CRM child "+table);
    const query=source.slice(0,320);
    assert.ok(query.includes('.eq("organization_id",org).eq("account_id",accountId)'),"Missing account/tenant filter: "+table);
  }
  assert.doesNotMatch(detail,/\.insert\(|\.update\(|\.delete\(|<form\b/);
  assert.match(detail,/const LIMIT = 50/);
});

test("CRM search filters allow only declared lifecycle and lead states",()=>{
  assert.equal(crmLifecycleFilter(undefined),"all");
  assert.equal(crmLeadStatusFilter(""),"all");
  for(const state of ["prospect","onboarding","customer","inactive"]) {
    assert.equal(crmLifecycleFilter(state),state);
    assert.ok(CRM_SEARCH_LIFECYCLES.includes(state));
  }
  for(const state of ["new","qualified","disqualified","converted"]) {
    assert.equal(crmLeadStatusFilter(state),state);
    assert.ok(CRM_SEARCH_LEAD_STATUSES.includes(state));
  }
  for(const bad of ["' OR 1=1","pending","won","ALL","all,converted","%","user"]) {
    assert.throws(()=>crmLifecycleFilter(bad),bad);
    assert.throws(()=>crmLeadStatusFilter(bad),bad);
  }
});

test("CRM filtered search links preserve tenant, text, lifecycle and lead state",()=>{
  const org="11111111-1111-4111-8111-111111111111";
  const next=crmSearchHref(org,"Grupo Norte",3,"customer","qualified");
  const url=new URL(next,"https://crm.example.test");
  assert.equal(url.searchParams.get("organization_id"),org);
  assert.equal(url.searchParams.get("q"),"Grupo Norte");
  assert.equal(url.searchParams.get("page"),"3");
  assert.equal(url.searchParams.get("lifecycle"),"customer");
  assert.equal(url.searchParams.get("lead_status"),"qualified");
  assert.throws(()=>crmSearchHref(org,"Empresa",0,"unknown","new"));
  assert.throws(()=>crmSearchHref(org,"Empresa",-1));
  assert.throws(()=>crmSearchHref(org,"Empresa",10000));
});

test("CRM search UI applies only allowlisted exact filters and carries them across pages",()=>{
  const page=readFileSync("app/crm/search/page.tsx","utf8");
  assert.match(page,/lifecycle = crmLifecycleFilter\(params\.lifecycle\)/);
  assert.match(page,/leadStatus = crmLeadStatusFilter\(params\.lead_status\)/);
  assert.match(page,/if \(lifecycle !== "all"\) accountQuery\.eq\("lifecycle",lifecycle\)/);
  assert.match(page,/if \(leadStatus !== "all"\) leadQuery\.eq\("status",leadStatus\)/);
  assert.match(page,/crmSearchHref\(org,term,page-1,lifecycle,leadStatus\)/);
  assert.match(page,/crmSearchHref\(org,term,page\+1,lifecycle,leadStatus\)/);
  assert.doesNotMatch(page,/\.filter\(|\.or\(/);
});
