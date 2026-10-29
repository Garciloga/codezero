import test from "node:test";
import assert from "node:assert/strict";
import { loadTs } from "./helpers/load-typescript.mjs";

const contracts = loadTs("lib/roadmap-foundations/contracts.ts");
const catalog = loadTs("lib/roadmap-foundations/catalog.ts");
const jobs = loadTs("lib/roadmap-foundations/jobs-addon.ts");

test("roadmap foundations cover six blocks with unique IDs and remain non-live", () => {
  assert.deepEqual([...new Set(catalog.ROADMAP_FOUNDATION_ITEMS.map(x => x.block))], [1,2,3,4,5,6]);
  assert.equal(catalog.ROADMAP_FOUNDATION_ITEMS.length >= 35, true);
  assert.equal(new Set(catalog.ROADMAP_FOUNDATION_ITEMS.map(x => x.id)).size,
    catalog.ROADMAP_FOUNDATION_ITEMS.length);
  for (const item of catalog.ROADMAP_FOUNDATION_ITEMS) {
    assert.equal(item.implementationRequired, true);
    assert.ok(["planned", "scaffolded"].includes(item.state));
    assert.ok(item.securityGate.length > 8);
    assert.ok(item.dependencies.length > 0);
  }
  assert.equal(catalog.itemsForBlock(6).length >= 6, true);
});

test("tenant and purpose-bound consent comparisons reject empty or revoked values", () => {
  assert.equal(contracts.sameTenant("org-one","org-one"), true);
  assert.equal(contracts.sameTenant("org-one","org-two"), false);
  assert.equal(contracts.sameTenant("",""), false);
  const good = {userId:"u",purpose:"capture",grantedAt:"2026-10-22T00:00:00Z",
    revokedAt:null,policyVersion:"v1"};
  assert.equal(contracts.hasActiveConsent(good, "capture"), true);
  assert.equal(contracts.hasActiveConsent(good, "share_with_employer"), false);
  assert.equal(contracts.hasActiveConsent({...good,revokedAt:"2026-10-22T01:00:00Z"},"capture"),false);
});

test("external jobs are invisible without a separately approved runtime release", () => {
  const individual = {
    source:"trusted_server",actorUserId:"u",accountType:"individual",
    organizationId:null,organizationAddonActive:false,userAddonActive:true,
    activeIndividualPro:true,employeeAccessApproved:false
  };
  const enterprise = {...individual,accountType:"organization",organizationId:"org-a",
    organizationAddonActive:true,employeeAccessApproved:true};
  assert.equal(jobs.EXTERNAL_JOBS_ADDON_RELEASED,false);
  assert.equal(jobs.mayAccessExternalVacancies(null),false);
  assert.equal(jobs.mayAccessExternalVacancies(individual),false);
  assert.equal(jobs.mayAccessExternalVacancies(enterprise),false);
  assert.equal(jobs.mayAccessExternalVacancies({...individual,source:"client"}),false);
});

test("individual Pro discount is isolated from B2B, free, and base subscription", () => {
  const individual = {
    source:"trusted_server",actorUserId:"u",accountType:"individual",
    organizationId:null,organizationAddonActive:false,userAddonActive:false,
    activeIndividualPro:true,employeeAccessApproved:false
  };
  assert.equal(jobs.individualProAddonDiscountBps(individual),2000);
  assert.equal(jobs.individualProAddonDiscountBps({...individual,activeIndividualPro:false}),0);
  assert.equal(jobs.individualProAddonDiscountBps({...individual,accountType:"organization",organizationId:"org-a"}),0);
  assert.equal(jobs.individualProAddonDiscountBps({...individual,source:"client"}),0);
  assert.equal(jobs.individualProAddonDiscountBps(null),0);
});
