import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("owner-only discount administration",()=>{
 // The menu moved from vivo-shell to lib/navigation-workspaces.ts and the settings catalog.
 const menu=src("lib/navigation-workspaces.ts"), settings=src("lib/settings-catalog.ts"),
  admin=src("app/admin/page.tsx"), page=src("app/admin/p0-discounts/page.tsx");
 const ownerBlock=menu.slice(menu.indexOf("c.operatorRole==='owner'?["),menu.indexOf("]:[])",menu.indexOf("c.operatorRole==='owner'?[")));
 assert.ok(ownerBlock.includes("item('Descuentos comerciales','/admin/p0-discounts'"),'discount menu item must sit inside the owner-only block');
 const platform=settings.slice(settings.indexOf("if(c.platformOwner){"));
 assert.ok(platform.includes("'/admin/p0-discounts'"),'settings link must sit inside the platform-owner block');
 assert.ok(!settings.slice(0,settings.indexOf("if(c.platformOwner){")).includes("/admin/p0-discounts"));
 assert.ok(admin.includes("{operatorRole==='owner'&&<a className=\"btn\" href=\"/admin/p0-discounts\">"));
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
