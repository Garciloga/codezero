import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const src=(p)=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("owner-only discount administration",()=>{
 const menu=src("app/components/vivo-shell.tsx"), page=src("app/admin/p0-discounts/page.tsx");
 assert.ok(menu.includes("Descuentos comerciales"));
 assert.ok(menu.includes("operatorRole==='owner'"));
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
