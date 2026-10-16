import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const root = process.cwd();
const file = (path) => readFileSync(join(root, path), "utf8");
const area = "app/(public)/garciloga/";

test("public experience is isolated in its own route and CSS module", () => {
  const layout = file(area + "layout.tsx");
  const nav = file(area + "local-nav.tsx");
  assert.match(layout, /showcase\.module\.css/);
  assert.match(layout, /LocalShowcaseNav/);
  for (const route of ["/garciloga","/garciloga/modulos","/garciloga/demo","/garciloga/planes","/garciloga/contacto"]) {
    assert.ok(nav.includes('"' + route + '"'), route);
  }
  assert.match(nav, /aria-current/);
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
  assert.match(page, /key={query.area/);
  assert.match(client, /areas.find\(candidate => candidate === initialArea\)/);
  assert.match(client, /ArrowRight/);
  assert.match(client, /aria-pressed/);
  assert.match(client, /setStep\(DEMO_STEPS.findIndex/);
  assert.match(client, /setAnswer\(null\)/);
  assert.match(client, /DECISION_CASES\[area\]/);
  assert.match(client, /role="status"/);
  assert.match(client, /type="radio"/);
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

test("every module has a canonical, statically generated detail with a safe fallback", () => {
  const details = file(area + "modulos/[id]/page.tsx");
  assert.match(details, /generateStaticParams/);
  assert.match(details, /generateMetadata/);
  assert.match(details, /notFound\(\)/);
  assert.match(details, /canonical/);
  assert.match(details, /Concepto|disponibilidad|Estado de disponibilidad/);
  const cards = file(area + "modulos/page.tsx");
  assert.match(cards, /"\/garciloga\/modulos\/" \+ area.id/);
});

test("the public experience provides local loading, errors and unknown-route fallbacks", () => {
  const loading = file(area + "loading.tsx");
  const error = file(area + "error.tsx");
  const missing = file(area + "not-found.tsx");
  assert.match(loading, /role="status"/);
  assert.match(error, /"use client"/);
  assert.match(error, /reset\(\)/);
  assert.doesNotMatch(error, /console\.error|error\.message/);
  assert.match(missing, /\/garciloga\/modulos/);
});

test("decision exercises are fictional, mutually exclusive and do not store responses", () => {
  const examples = file(area + "content.ts");
  const ui = file(area + "demo/sandbox.tsx");
  for (const areaId of ["personas","relaciones","formacion","soporte"]) {
    assert.ok(examples.includes("  " + areaId + ": {"), areaId);
  }
  assert.match(examples, /DECISION_CASES/);
  assert.match(ui, /type="radio"/);
  assert.match(ui, /setRevealed\(false\)/);
  assert.match(ui, /setAnswer\(null\)/);
  assert.match(ui, /decision\.correct/);
  assert.doesNotMatch(ui, /fetch\(|localStorage|sessionStorage|supabase/i);
});

test("marketing experience is not indexed before an explicit SEO release switch", () => {
  const seo = file(area + "seo.ts");
  assert.match(seo, /GARCILOGA_PUBLIC_EXPERIENCE_INDEX/);
  assert.match(seo, /index: false/);
  assert.match(seo, /follow: false/);
  for (const path of ["page.tsx","modulos/page.tsx","modulos/[id]/page.tsx","planes/page.tsx","contacto/page.tsx"]) {
    assert.match(file(area + path), /publicShowcaseRobots\(\)/);
  }
  assert.match(file(area + "demo/page.tsx"), /index: false/);
});
