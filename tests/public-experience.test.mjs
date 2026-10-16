import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.cwd();
const file = (path) => readFileSync(join(root, path), "utf8");
const area = "app/(public)/garciloga/";

test("public experience is isolated in its own route and CSS module", () => {
  const layout = file(area + "layout.tsx");
  assert.match(layout, /showcase\.module\.css/);
  for (const route of ["/garciloga","/garciloga/modulos","/garciloga/demo","/garciloga/planes","/garciloga/contacto"]) {
    assert.ok(layout.includes('"' + route + '"'), route);
  }
  const css = file(area + "showcase.module.css");
  assert.match(css, /prefers-reduced-motion/);
  assert.match(css, /focus-visible/);
  assert.match(css, /max-width:650px/);
});

test("demo is explicitly fictional and never calls an API or writes user data", () => {
  const page = file(area + "demo/page.tsx");
  const client = file(area + "demo/sandbox.tsx");
  assert.match(page, /index: false/);
  assert.match(page, /datos inventados/);
  assert.match(client, /use client/);
  assert.match(client, /aria-selected/);
  assert.match(page, /initialArea={query.area}/);
  assert.match(client, /areas.find\(candidate => candidate === initialArea\)/);
  assert.match(client, /ArrowRight/);
  assert.match(client, /aria-pressed/);
  assert.doesNotMatch(client, /fetch\(|supabase|stripe|localStorage|sessionStorage/i);
});

test("marketing plan details come from approved public plan data, never invented prices", () => {
  const plans = file(area + "planes/page.tsx");
  assert.match(plans, /getPublicPlans\(\)/);
  assert.match(plans, /\.\.\/\.\.\/\.\.\/\.\.\/lib\/public-plans-server/);
  assert.match(plans, /planPrice\(/);
  assert.match(plans, /planes no están disponibles/);
  assert.doesNotMatch(plans, /\/checkout|priceId|stripe/i);
});

test("static public experience pages declare metadata and keep demonstration status clear", () => {
  for (const page of ["page.tsx","modulos/page.tsx","demo/page.tsx","planes/page.tsx","contacto/page.tsx"]) {
    assert.match(file(area + page), /export const metadata/);
  }
  const content = file(area + "content.ts");
  assert.match(content, /Concepto en desarrollo/);
  assert.match(content, /Experiencia existente/);
});
