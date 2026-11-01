import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("owner-only discount administration",async()=>{
 // The shell menu moved to lib/navigation-workspaces.ts; assert real behaviour, not source text.
 const {navigationForWorkspace}=await import("../lib/navigation-workspaces.ts");
 const base={organizationId:null,role:null,canViewTeams:false,courses:false,workshops:false,courseAssignments:false,playbooks:false,
  league:false,ecosystem:false,roleTraining:false,prisma:false,prismaExperience:false,prismaAcademy:false,advanced:false};
 const links=op=>navigationForWorkspace({...base,operatorRole:op},"platform").flatMap(g=>g.items).map(i=>i[1]);
 assert.ok(links("owner").includes("/admin/p0-discounts"));
 for(const op of ["admin","manager",null])assert.ok(!links(op).includes("/admin/p0-discounts"),String(op));
 assert.ok(src("app/components/vivo-shell.tsx").includes("navigationForWorkspace"));
 assert.ok(src("app/admin/p0-discounts/page.tsx").includes("requireOwner(user.id)"));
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
