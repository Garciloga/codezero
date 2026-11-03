import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {navigationForWorkspace} from '../lib/navigation-workspaces.ts';
const navHrefs=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[1]));
const navLabels=(over={},space='personal')=>navigationForWorkspace({...{organizationId:null,role:null,canViewTeams:false,operatorRole:null,courses:true,workshops:false,courseAssignments:false,playbooks:false,league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false},...over},space).flatMap(g=>g.items.map(i=>i[0]));
const src=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("owner-only discount administration",()=>{
 const menu=src("app/components/vivo-shell.tsx"), page=src("app/admin/p0-discounts/page.tsx");
 // Menu moved to lib/navigation-workspaces.ts: owner sees it, platform admin and customers do not.
 assert.ok(menu.includes("navigationForWorkspace"));
 assert.ok(navLabels({operatorRole:'owner'},'platform').includes("Descuentos comerciales"));
 assert.ok(!navLabels({operatorRole:'admin'},'platform').includes("Descuentos comerciales"));
 assert.ok(!navLabels({operatorRole:null},'personal').includes("Descuentos comerciales"));
 assert.ok(page.includes("requireOwner(user.id)"));
});
test("discount authorizations cannot activate live checkout",()=>{
 const api=src("app/api/admin/p0-discounts/route.ts"), checkout=src("app/api/stripe/checkout/route.ts");
 assert.ok(api.includes("requireOwner(user.id)"));
 assert.ok(api.includes("p0_discount_grant_create"));
 assert.ok(api.includes("duration:'once'"));
 assert.ok(api.includes("GARCILOGA_P0_DISCOUNT_OWNER"));
 assert.ok(checkout.includes("workspaceSandboxEnabled()"));
 assert.ok(checkout.includes("sk_test_"));
});
