import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("owner-only discount administration",()=>{
 // The shell renders the menu built by lib/navigation-workspaces.ts.
 const menu=src("lib/navigation-workspaces.ts"), page=src("app/admin/p0-discounts/page.tsx");
 assert.ok(menu.includes("item('Descuentos comerciales','/admin/p0-discounts','billing')"));
 assert.match(menu,/c\.operatorRole==='owner'\?\[[\s\S]*?Descuentos comerciales[\s\S]*?\]:\[\]/);
 assert.ok(page.includes("requireOwner(user.id)"));
});
test("platform admins and organization owners do not get the owner-only discount link",async()=>{
 const {navigationForWorkspace}=await import("../lib/navigation-workspaces.ts");
 const base={organizationId:null,role:null,canViewTeams:false,courses:true,workshops:true,courseAssignments:true,playbooks:true,league:true,ecosystem:true,roleTraining:true,prisma:true,prismaExperience:true,prismaAcademy:true,advanced:true};
 const hrefs=(c,w)=>navigationForWorkspace(c,w).flatMap(g=>g.items).map(i=>i[1]);
 assert.ok(hrefs({...base,operatorRole:"owner"},"platform").includes("/admin/p0-discounts"));
 assert.ok(!hrefs({...base,operatorRole:"admin"},"platform").includes("/admin/p0-discounts"));
 const orgOwner={...base,organizationId:"11111111-1111-4111-8111-111111111111",role:"owner",operatorRole:null};
 for(const w of ["personal","team","company","platform"])assert.ok(!hrefs(orgOwner,w).includes("/admin/p0-discounts"),w);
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
