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
  for (const route of ["/garciloga","/garciloga/modulos","/garciloga/demo","/garciloga/recorrido","/garciloga/planes","/garciloga/contacto"]) {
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
  assert.match(page, /initialArea={initialArea}/);
  assert.match(page, /key={initialArea}/);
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
  for (const page of ["page.tsx","modulos/page.tsx","demo/page.tsx","recorrido/page.tsx","planes/page.tsx","contacto/page.tsx"]) {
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
  for (const path of ["page.tsx","modulos/page.tsx","modulos/[id]/page.tsx","recorrido/page.tsx","planes/page.tsx","contacto/page.tsx"]) {
    assert.match(file(area + path), /publicShowcaseRobots\(\)/);
  }
  assert.match(file(area + "demo/page.tsx"), /index: false/);
});


test("the new public storyboard is reachable, deep-linkable and explicitly non-operational", () => {
  const landing = file(area + "page.tsx");
  const nav = file(area + "local-nav.tsx");
  const page = file(area + "recorrido/page.tsx");
  const scene = file(area + "recorrido/story.tsx");
  const data = file(area + "recorrido/content.ts");
  assert.match(landing, /\/garciloga\/recorrido/);
  assert.match(nav, /\/garciloga\/recorrido/);
  assert.match(page, /initialStoryIndex\(etapa\)/);
  assert.match(page, /publicShowcaseRobots\(\)/);
  assert.match(data, /export const STORY_STEPS/);
  assert.match(scene, /aria-current=\{index === active \? "step"/);
  assert.match(scene, /role="status"/);
  assert.match(scene, /type="button"/);
  assert.match(scene, /aria-pressed/);
  assert.match(scene, /<progress/);
  assert.match(scene, /Reiniciar recorrido/);
  assert.doesNotMatch(scene, /fetch\(|supabase|stripe|localStorage|sessionStorage/i);
});

test("storyboard stage data has four independent areas and no live integrations", () => {
  const data = file(area + "recorrido/content.ts");
  for (const id of ["equipo","cliente","habilidades","solucion"]) {
    assert.match(data, new RegExp('id: "' + id + '"'));
  }
  for (const areaId of ["personas","relaciones","formacion","soporte"]) {
    assert.match(data, new RegExp('area: "' + areaId + '"'));
  }
  assert.match(data, /index === -1 \? 0 : index/);
  assert.match(data, /fictiti|ficticio|fictitious/i);
});

test("mobile storyboard respects reduced motion and does not alter shared CSS", () => {
  const css = file(area + "showcase.module.css");
  const nav = file(area + "local-nav.tsx");
  const demo = file(area + "demo/sandbox.tsx");
  assert.match(css, /journeySteps/);
  assert.match(css, /max-width:520px/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /:focus-visible/);
  assert.match(nav, /aria-current/);
  assert.match(demo, /filterSummary/);
  assert.match(demo, /aria-live="polite"/);
});


test("each conceptual module links into its matching story stage without external calls", () => {
  const details = file(area + "modulos/[id]/page.tsx");
  const story = file(area + "recorrido/story.tsx");
  assert.match(details, /garciloga\/recorrido\?etapa=/);
  for (const slug of ["equipo","cliente","habilidades","solucion"]) {
    assert.ok(details.includes('"' + slug + '"'), slug);
  }
  assert.match(story, /garciloga\/modulos\//);
  assert.match(story, /garciloga\/demo\?area=/);
  assert.match(story, /aria-label="Profundizar en esta etapa"/);
  assert.doesNotMatch(story, /fetch\(|supabase|stripe/i);
});


function relativeLuminance(hex) {
  const rgb = [1,3,5].map(i => Number.parseInt(hex.slice(i, i+2), 16) / 255)
    .map(v => v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
}
function contrastRatio(a, b) {
  const lighter = Math.max(relativeLuminance(a), relativeLuminance(b));
  const darker = Math.min(relativeLuminance(a), relativeLuminance(b));
  return (lighter + 0.05) / (darker + 0.05);
}

test("key small-type foregrounds satisfy WCAG AA contrast in the public palette", () => {
  const css = file(area + "showcase.module.css");
  const pairs = [
    ["#52675e","#f4f6ef","fine print"],
    ["#50675c","#f1f6ee","dashboard preview captions"],
    ["#44705c","#ffffff","module numbering"],
    ["#4b7765","#f4f6ef","eyebrow on paper"],
    ["#526a5a","#f4f6ef","journey disclaimer"]
  ];
  for (const [foreground, background, label] of pairs) {
    assert.ok(css.includes("color:" + foreground), label + ": declared foreground");
    assert.ok(contrastRatio(foreground,background) >= 4.5, label + ": contrast below 4.5:1");
  }
});


test("the responsive navigation has a keyboard-operable menu and preserves active links", () => {
  const nav = file(area + "local-nav.tsx");
  const css = file(area + "showcase.module.css");
  assert.match(nav, /<details/);
  assert.match(nav, /<summary/);
  assert.match(nav, /Escape/);
  assert.match(nav, /aria-current/);
  assert.match(nav, /\/garciloga\/preguntas/);
  assert.match(css, /\.mobileMenu/);
  assert.match(css, /\.mobileMenuLinks/);
  assert.match(css, /max-width:650px/);
});

test("FAQ clarifies conceptual scope, offers published policies and is noindex by default", () => {
  const page = file(area + "preguntas/page.tsx");
  const landing = file(area + "page.tsx");
  assert.match(page, /publicShowcaseRobots\(\)/);
  assert.match(page, /canonical: "\/garciloga\/preguntas"/);
  assert.match(page, /No\. Los nombres, personas/);
  assert.match(page, /\/garciloga\/planes/);
  assert.match(page, /\/terms/);
  assert.match(page, /\/privacy/);
  assert.match(landing, /\/garciloga\/preguntas/);
});

test("changes in interactive views provide polite announcements without network calls", () => {
  const story = file(area + "recorrido/story.tsx");
  const demo = file(area + "demo/sandbox.tsx");
  assert.match(story, /srOnly/);
  assert.match(story, /aria-live="polite"/);
  assert.match(story, /Number\.isFinite\(initialIndex\)/);
  assert.match(demo, /Área seleccionada:/);
  assert.match(demo, /aria-live="polite"/);
  assert.doesNotMatch(story + demo, /fetch\(|localStorage|sessionStorage|stripe|supabase/i);
});

test("all scoped TypeScript files parse as TypeScript/TSX", async (t) => {
  let ts;
  try { const loaded = await import("typescript"); ts = loaded.default ?? loaded; }
  catch { t.skip("TypeScript is not installed in this checkout"); return; }
  const { readdirSync } = await import("node:fs");
  const { join: joinPath, relative } = await import("node:path");
  const sourceRoot = joinPath(root, area);
  const pending = [sourceRoot];
  const errors = [];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const absolute = joinPath(current, entry.name);
      if (entry.isDirectory()) { pending.push(absolute); continue; }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      const relativePath = relative(root, absolute);
      const kind = entry.name.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
      const parsed = ts.createSourceFile(relativePath, readFileSync(absolute, "utf8"), ts.ScriptTarget.Latest, true, kind);
      for (const diagnostic of parsed.parseDiagnostics) {
        errors.push(relativePath + ": " + ts.flattenDiagnosticMessageText(diagnostic.messageText, " "));
      }
    }
  }
  assert.deepEqual(errors, []);
});

test("all scoped relative imports resolve to files in the checkout", async () => {
  const { existsSync, readdirSync } = await import("node:fs");
  const { join: joinPath, dirname, resolve } = await import("node:path");
  const pending = [joinPath(root, area)];
  const unresolved = [];
  while (pending.length) {
    const current = pending.pop();
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const absolute = joinPath(current, entry.name);
      if (entry.isDirectory()) { pending.push(absolute); continue; }
      if (!/\.(ts|tsx)$/.test(entry.name)) continue;
      const content = readFileSync(absolute, "utf8");
      const regex = /\bfrom\s+["'](\.[^"']+)["']|\bimport\s+["'](\.[^"']+)["']/g;
      let match;
      while ((match = regex.exec(content)) !== null) {
        const target = resolve(dirname(absolute), match[1] ?? match[2]);
        const candidates = [target, target + ".ts", target + ".tsx", target + ".js", target + ".mjs",
          target + ".css", target + ".json", joinPath(target, "index.ts"), joinPath(target, "index.tsx")];
        if (!candidates.some(existsSync)) unresolved.push(absolute + " → " + (match[1] ?? match[2]));
      }
    }
  }
  assert.deepEqual(unresolved, []);
});


test("all class names used by the public showcase have a corresponding local CSS selector", async () => {
  const { readdirSync } = await import("node:fs");
  const { join: joinPath } = await import("node:path");
  const css = file(area + "showcase.module.css");
  const pending = [joinPath(root, area)];
  const missing = [];
  while (pending.length) {
    const dir = pending.pop();
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const absolute = joinPath(dir, entry.name);
      if (entry.isDirectory()) { pending.push(absolute); continue; }
      if (!entry.name.endsWith(".tsx")) continue;
      const source = readFileSync(absolute, "utf8");
      if (!source.includes("showcase.module.css")) continue;
      for (const [, name] of source.matchAll(/\bstyles\.([A-Za-z]\w*)/g)) {
        const regex = new RegExp("\\." + name + "(?=[\\s:{.#>+~,\\[])");
        if (!regex.test(css)) missing.push(absolute + ": " + name);
      }
    }
  }
  assert.deepEqual(missing, []);
});


test("optional browser QA cannot target external hosts without explicit opt-in", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const doc = file(area + "QA_BROWSER.md");
  assert.match(qa, /GARCILOGA_PREVIEW_BASE_URL/);
  assert.match(qa, /GARCILOGA_ALLOW_EXTERNAL_QA/);
  assert.match(qa, /explicitRemotePermission/);
  assert.match(qa, /url\.protocol === "https:"/);
  assert.match(qa, /mkdtemp/);
  assert.doesNotMatch(qa, /fetch\(|\/api\/stripe|\/api\/auth/);
  assert.match(doc, /NO ejecutada|NO ejecutadas|todavía NO ejecutada/i);
});


test("all explicit foreground/background pairs in the scoped stylesheet meet WCAG AA", () => {
  const css = file(area + "showcase.module.css");
  const failures = [];
  for (const [,selector,body] of css.matchAll(/([^{}]+)\{([^{}]+)\}/g)) {
    const colors = [...body.matchAll(/(?:^|;)\s*color:\s*(#[0-9a-fA-F]{6})/g)];
    const backgrounds = [...body.matchAll(/(?:^|;)\s*background(?:-color)?:\s*(#[0-9a-fA-F]{6})/g)];
    if (!colors.length || !backgrounds.length) continue;
    const foreground = colors.at(-1)[1];
    const background = backgrounds.at(-1)[1];
    if (contrastRatio(foreground, background) < 4.5) {
      failures.push(selector.trim() + ": " + foreground + " on " + background);
    }
  }
  assert.deepEqual(failures, []);
});

test("browser QA blocks HTTP mutations before the first page load", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const routePosition = qa.indexOf('page.route("**/*"');
  const navigatePosition = qa.indexOf('page.goto(');
  assert.ok(routePosition >= 0 && navigatePosition > routePosition);
  assert.match(qa, /"GET", "HEAD", "OPTIONS"/);
  assert.match(qa, /route\.abort\("blockedbyclient"\)/);
  assert.match(qa, /await route\.continue\(\)/);
});


test("scoped high-contrast support preserves focus, current and pressed selection", () => {
  const css = file(area + "showcase.module.css");
  assert.match(css, /@media \(forced-colors: active\)/);
  assert.match(css, /outline: 3px solid Highlight/);
  assert.match(css, /aria-current="step"/);
  assert.match(css, /aria-selected="true"/);
  assert.match(css, /HighlightText/);
  assert.match(css, /decisionOption:has\(input:checked\)/);
  assert.match(css, /\.filterGroup button\{[^}]*min-height:44px/);
});


test("browser QA covers every module detail and preview indexing safeguards", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  for (const id of ["personas", "relaciones", "formacion", "soporte"]) {
    assert.match(qa, new RegExp('"/garciloga/modulos/' + id + '"'));
  }
  assert.match(qa, /GARCILOGA_EXPECT_INDEXABLE/);
  assert.match(qa, /noindex/i);
  assert.match(qa, /main h1/);
  assert.match(qa, /etapa=solucion/);
  assert.match(qa, /area=soporte/);
  assert.match(qa, /keyboard\.press\("End"\)/);
  assert.match(qa, /keyboard\.press\("Escape"\)/);
});


test("approved plan limits use meaningful unlimited wording", () => {
  const plans = file(area + "planes/page.tsx");
  assert.match(plans, /function monthlyLimitLabel/);
  assert.match(plans, /limit === -1/);
  assert.match(plans, /Sin límite mensual de /);
  for (const noun of ["ejercicios", "exámenes", "entregas"]) {
    assert.match(plans, new RegExp('monthlyLimitLabel\\(plan\\.[a-z_]+, "' + noun + '"\\)'));
  }
  assert.doesNotMatch(plans, /planLimit\(plan\.exercise_limit\)\} ejercicios \/ mes/);
});

test("demo module selection stays shareable without external requests", () => {
  const client = file(area + "demo/sandbox.tsx");
  assert.match(client, /URLSearchParams\(window\.location\.search\)/);
  assert.match(client, /nextQuery\.set\("area", next\)/);
  assert.match(client, /window\.history\.pushState/);
  assert.match(client, /PRODUCT_AREAS\.map/);
  assert.doesNotMatch(client, /fetch\(|localStorage|sessionStorage|supabase|stripe/i);
});


test("small dashboard metric caption uses AA-compliant contrast on its card background", () => {
  const css = file(area + "showcase.module.css");
  assert.match(css, /\.secondaryMetric small\{font-size:11px;color:#536b60\}/);
  assert.match(css, /\.secondaryMetric\{[^}]*background:#f4f9f4/);
  assert.ok(contrastRatio("#536b60", "#f4f9f4") >= 4.5);
});


test("browser QA records JavaScript exceptions and supports opt-in axe accessibility scans", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /page\.on\("pageerror"/);
  assert.match(qa, /runtimeErrors\.length/);
  assert.match(qa, /GARCILOGA_RUN_AXE/);
  assert.match(qa, /@axe-core\/playwright/);
  assert.match(qa, /"wcag21aa"/);
  assert.match(qa, /report\.audits\.push/);
  assert.match(qa, /phase: "accessibility"/);
  assert.match(docs, /auditoría axe y navegación real todavía no ejecutadas/i);
});

test("browser QA records failed browser launch and avoids redundant support assertions", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(qa, /phase: "launch"/);
  assert.match(qa, /try \{ browser = await playwright\[engine\]\.launch/);
  const repeated = qa.match(/assert\.equal\(await page\.getByRole\("tab", \{ name: "Soporte" \}\)\.getAttribute\("aria-selected"\), "true"\);/g) ?? [];
  assert.equal(repeated.length, 3, "One after deep link, one after Back, one after End key");
});


test("pure storyboard and decision data execute consistently after TypeScript compilation", async (t) => {
  let ts;
  try { const loaded = await import("typescript"); ts = loaded.default ?? loaded; }
  catch { t.skip("Requires the existing TypeScript dev dependency in a full checkout"); return; }
  const { runInNewContext } = await import("node:vm");
  function loadPureModule(relativePath) {
    const source = file(area + relativePath);
    assert.doesNotMatch(source, /^\s*import\s/m, "Scenario data must remain dependency-free");
    const transpiled = ts.transpileModule(source, {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 }
    });
    const exports = {};
    runInNewContext(transpiled.outputText, { exports }, { timeout: 500,
      filename: relativePath });
    return exports;
  }
  const product = loadPureModule("content.ts");
  const journey = loadPureModule("recorrido/content.ts");
  const areas = product.PRODUCT_AREAS.map(item => item.id);
  assert.equal(areas.length, 4);
  assert.equal(new Set(areas).size, areas.length);
  assert.equal(journey.STORY_STEPS.length, areas.length);
  assert.equal(new Set(journey.STORY_STEPS.map(item => item.area)).size, areas.length);
  for (const areaId of areas) {
    assert.ok(journey.STORY_STEPS.some(item => item.area === areaId), areaId);
    assert.ok(product.DEMO_SCENARIOS[areaId], areaId);
    const challenge = product.DECISION_CASES[areaId];
    assert.ok(challenge, areaId);
    assert.equal(challenge.choices.length, 3);
    assert.ok(Number.isInteger(challenge.correct));
    assert.ok(challenge.correct >= 0 && challenge.correct < challenge.choices.length);
    assert.ok(challenge.choices.every(choice => typeof choice === "string" && choice.trim()));
  }
  assert.equal(journey.initialStoryIndex(undefined), 0);
  assert.equal(journey.initialStoryIndex("missing"), 0);
  for (const [index, item] of journey.STORY_STEPS.entries()) {
    assert.equal(journey.initialStoryIndex(item.id), index);
  }
});


test("public layout includes a keyboard skip link and focusable content target", () => {
  const layout = file(area + "layout.tsx");
  const css = file(area + "showcase.module.css");
  assert.match(layout, /href="#garciloga-public-content"/);
  assert.match(layout, /id="garciloga-public-content"/);
  assert.match(layout, /tabIndex=\{-1\}/);
  assert.match(css, /\.skipLink:focus-visible/);
  assert.match(css, /@media\(forced-colors:active\)/);
});


test("optional browser QA captures lab LCP and CLS without mislabeling them as field INP", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const helper = file(area + "qa/vitals.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /GARCILOGA_RUN_VITALS/);
  assert.match(qa, /page\.addInitScript\(installLabVitalsObserver\)/);
  assert.match(qa, /inpFieldData: "not-measured"/);
  assert.match(qa, /report\.vitals\.push/);
  assert.match(helper, /largest-contentful-paint/);
  assert.match(helper, /layout-shift/);
  assert.match(helper, /hadRecentInput/);
  assert.match(helper, /event/);
  assert.match(docs, /NO es INP real/);
});


test("lab layout shift probe uses session-window CLS and never reports synthetic INP", async () => {
  const { runInNewContext } = await import("node:vm");
  const helper = file(area + "qa/vitals.mjs")
    .replace("export function installLabVitalsObserver()", "function installLabVitalsObserver()");
  const callbacks = new Map();
  class FakeObserver {
    static supportedEntryTypes = ["largest-contentful-paint", "layout-shift", "event"];
    constructor(callback) { this.callback = callback; }
    observe({ type }) { callbacks.set(type, this.callback); }
  }
  const browser = { window: {}, PerformanceObserver: FakeObserver };
  runInNewContext(helper + "\ninstallLabVitalsObserver();", browser, { timeout: 500 });
  const emit = (type, entries) => callbacks.get(type)({ getEntries: () => entries });
  emit("largest-contentful-paint", [{ startTime: 207.6 }]);
  emit("layout-shift", [
    { startTime: 100, value: 0.04, hadRecentInput: false },
    { startTime: 150, value: 0.02, hadRecentInput: false },
    { startTime: 170, value: 0.90, hadRecentInput: true },
    { startTime: 2000, value: 0.04, hadRecentInput: false },
    { startTime: 2700, value: 0.08, hadRecentInput: false },
    { startTime: 8000, value: 0.05, hadRecentInput: false }
  ]);
  emit("event", [{ duration: 50 }, { duration: 120 }]);
  const state = browser.window.__garcilogaLabVitals;
  assert.equal(state.lcpMs, 208);
  assert.equal(state.cls, 0.12);
  assert.equal(state.maxEventDurationMs, 120);
  assert.equal(state.supported.lcp, true);
  assert.equal(state.supported.cls, true);
  assert.equal(state.supported.eventTiming, true);
  assert.ok(!Object.hasOwn(state, "inp"));
});


test("public story stage selection updates a validated shareable deep link", () => {
  const story = file(area + "recorrido/story.tsx");
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(story, /new URLSearchParams\(window\.location\.search\)/);
  assert.match(story, /query\.set\("etapa", STORY_STEPS\[index\]\.id\)/);
  assert.match(story, /window\.history\.pushState/);
  assert.match(story, /if \(index < 0 \|\| index >= STORY_STEPS\.length\) return/);
  assert.match(qa, /searchParams\.get\("etapa"\), "cliente"/);
  assert.doesNotMatch(story, /fetch\(|supabase|stripe|localStorage|sessionStorage/i);
});


test("browser QA blocks service workers so mutation interception cannot be bypassed", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(qa, /serviceWorkers: "block"/);
  assert.match(qa, /page\.route\("\*\*\/\*"/);
  assert.match(qa, /route\.abort\("blockedbyclient"\)/);
  assert.match(qa, /Saltar al contenido de Garciloga/);
  assert.match(qa, /document\.activeElement\?\.id/);
  assert.match(qa, /Revisar decisión/);
});

test("activity filters rely on one status announcement instead of a duplicate live list", () => {
  const sandbox = file(area + "demo/sandbox.tsx");
  assert.match(sandbox, /className=\{styles\.recordList\}>/);
  assert.doesNotMatch(sandbox, /className=\{styles\.recordList\} aria-live/);
  assert.match(sandbox, /className=\{styles\.filterSummary\} role="status" aria-live="polite"/);
});


test("remote browser QA requires exact approved Vercel preview hostname", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /GARCILOGA_QA_APPROVED_HOST/);
  assert.match(qa, /approvedHost === url\.hostname/);
  assert.match(qa, /url\.hostname\.endsWith\("\.vercel\.app"\)/);
  assert.match(qa, /url\.protocol === "https:"/);
  assert.match(qa, /if \(!local && !remoteAllowed\)/);
  assert.match(docs, /confirma entorno y commit/i);
});


test("axe results record every WCAG A and AA violation without inflating route visits", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /audits: \[\]/);
  assert.match(qa, /const violations = audit\.violations\.map/);
  assert.match(qa, /for \(const violation of violations\)/);
  assert.match(qa, /report\.errors\.push\(\{ engine, width, path, phase: "accessibility", \.\.\.violation \}\)/);
  assert.match(qa, /report\.audits\.push/);
  assert.doesNotMatch(qa, /report\.visited\.push\(\{ engine, width, path,\s*axeRules:/);
  assert.match(docs, /Todas/);
  assert.match(docs, /minor, moderate, serious o critical/);
});


test("story stages support arrow, Home and End keyboard navigation with focus tracking", () => {
  const story = file(area + "recorrido/story.tsx");
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(story, /function onStageKey\(event: KeyboardEvent<HTMLButtonElement>, index: number\)/);
  assert.match(story, /"ArrowRight" \|\| event\.key === "ArrowDown"/);
  assert.match(story, /"ArrowLeft" \|\| event\.key === "ArrowUp"/);
  assert.match(story, /event\.key === "Home"/);
  assert.match(story, /event\.key === "End"/);
  assert.match(story, /event\.preventDefault\(\)/);
  assert.match(story, /onKeyDown=\{event => onStageKey\(event, index\)\}/);
  assert.match(story, /\.focus\(\)/);
  assert.match(qa, /stageButtons\.last\(\)\.focus\(\)/);
  assert.match(qa, /keyboard\.press\("Home"\)/);
  assert.match(qa, /keyboard\.press\("ArrowLeft"\)/);
});


test("browser QA covers both feedback branches and WCAG 2.2 AA tags", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const scenarios = file(area + "content.ts");
  const docs = file(area + "QA_BROWSER.md");
  const supportDecision = scenarios.slice(scenarios.indexOf("export const DECISION_CASES"));
  assert.match(supportDecision, /soporte:\s*\{[\s\S]*?correct:\s*1,/);
  assert.match(qa, /"wcag22aa"/);
  assert.match(qa, /decisions\.first\(\)\.check\(\)/);
  assert.match(qa, /decisions\.nth\(1\)\.check\(\)/);
  assert.match(qa, /Changing the answer must reset the previous feedback/);
  assert.match(qa, /Buena decisión\./);
  assert.match(docs, /PowerShell/);
  assert.match(docs, /\$env:GARCILOGA_PREVIEW_BASE_URL/);
});


test("public demos share only allowlisted stage or area with accessible clipboard fallback", () => {
  const component = file(area + "share-preview-link.tsx");
  const demo = file(area + "demo/sandbox.tsx");
  const story = file(area + "recorrido/story.tsx");
  assert.match(component, /kind === "area" \? "\/garciloga\/demo" : "\/garciloga\/recorrido"/);
  assert.match(component, /new URL\(pathname, window\.location\.origin\)/);
  assert.match(component, /url\.searchParams\.set\(kind, value\)/);
  assert.match(component, /navigator\.clipboard\?\.writeText/);
  assert.match(component, /setCopyState\("manual"\)/);
  assert.match(component, /role="status" aria-live="polite"/);
  assert.match(component, /type="text" readOnly value=\{manualUrl\}/);
  assert.match(component, /onFocus=\{event => event\.currentTarget\.select\(\)\}/);
  assert.match(demo, /<SharePreviewLink key=\{area\} kind="area" value=\{area\}/);
  assert.match(story, /<SharePreviewLink key=\{step\.id\} kind="etapa" value=\{step\.id\}/);
  assert.doesNotMatch(component, /localStorage|sessionStorage|fetch\(|supabase|stripe/i);
});

test("module overview does not advertise unverified live integrations", () => {
  const source = file(area + "modulos/page.tsx");
  assert.match(source, /Cuatro áreas para explorar/);
  assert.match(source, /No implica que cada funcionalidad esté habilitada, integrada o lista/);
  assert.doesNotMatch(source, /Áreas que se conectan/);
});


test("share control resets stale clipboard feedback when the selected example changes", () => {
  const demo = file(area + "demo/sandbox.tsx");
  const story = file(area + "recorrido/story.tsx");
  assert.match(demo, /<SharePreviewLink key=\{area\} kind="area" value=\{area\}/);
  assert.match(story, /<SharePreviewLink key=\{step\.id\} kind="etapa" value=\{step\.id\}/);
});


test("browser QA exercises copied preview URL and manual fallback without sending data", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(qa, /__copiedDemoPreview/);
  assert.match(qa, /"\/garciloga\/demo\?area=soporte"/);
  assert.match(qa, /Object\.defineProperty\(navigator, "clipboard"/);
  assert.match(qa, /throw new Error\("Denied in QA"\)/);
  assert.match(qa, /getByRole\("textbox", \{ name: "Enlace de ejemplo para copiar" \}\)/);
  assert.match(qa, /sharedLink/);
});


test("sharing denies unknown module or story IDs before reaching the clipboard", () => {
  const share = file(area + "share-preview-link.tsx");
  assert.match(share, /PRODUCT_AREAS/);
  assert.match(share, /STORY_STEPS/);
  assert.match(share, /new Set\(PRODUCT_AREAS\.map\(item => item\.id\)\)/);
  assert.match(share, /new Set\(STORY_STEPS\.map\(item => item\.id\)\)/);
  assert.match(share, /if \(!ALLOWED_SHARE_IDS\[kind\]\.has\(value\)\)/);
  assert.match(share, /setCopyState\("invalid"\)/);
  assert.match(share, /Esta vista no tiene un enlace compartible/);
  assert.ok(share.indexOf("ALLOWED_SHARE_IDS[kind].has(value)") < share.indexOf("navigator.clipboard"));
});

test("mobile journey keeps the visual reading order equal to the semantic DOM order", () => {
  const css = file(area + "showcase.module.css");
  const story = file(area + "recorrido/story.tsx");
  assert.match(css, /\.journeyMock\{order:0\}/);
  assert.doesNotMatch(css, /\.journeyMock\{order:-1\}/);
  assert.ok(story.indexOf('className={styles.journeyNarrative}') <
    story.indexOf('className={styles.journeyMock}'));
});


test("native mobile and FAQ disclosures show focus in standard and forced-color themes", () => {
  const css = file(area + "showcase.module.css");
  assert.match(css, /\.scope \.mobileMenu summary:focus-visible/);
  assert.match(css, /\.scope \.faqList summary:focus-visible/);
  assert.match(css, /outline:3px solid #216c47/);
  assert.match(css, /outline:3px solid Highlight/);
  const faq = file(area + "preguntas/page.tsx");
  assert.match(faq, /<details key=\{question\}>/);
  assert.match(faq, /<summary>\{question\}<\/summary>/);
});


test("browser QA treats blocked writes and side-effecting API reads as failures", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /phase: "blocked-http-write", method/);
  assert.match(qa, /phase: "blocked-api-read"/);
  assert.match(qa, /destination\.origin === url\.origin/);
  assert.match(qa, /destination\.pathname\.startsWith\("\/api\/"\)/);
  assert.match(qa, /route\.abort\("blockedbyclient"\)/);
  assert.match(docs, /blocked-http-write/);
  assert.match(docs, /blocked-api-read/);
});

test("browser QA records uncaught JavaScript errors exactly once", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(qa, /page\.on\("pageerror"/);
  assert.match(qa, /runtimeErrors\.map\(error => \(\{ engine, phase: "javascript"/);
  assert.doesNotMatch(qa, /assert\.equal\(runtimeErrors\.length, errorsBefore/);
  assert.doesNotMatch(qa, /const errorsBefore = runtimeErrors\.length/);
});


test("fictitious demo remains noindex even when marketing QA is indexable", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const demo = file(area + "demo/page.tsx");
  assert.match(qa, /path === "\/garciloga\/demo" \|\| !indexableRelease/);
  assert.match(qa, /GARCILOGA_EXPECT_INDEXABLE === "1"/);
  assert.match(qa, /assert\.doesNotMatch\(robots \?\? "", \/noindex\/i/);
  assert.match(demo, /robots: \{ index: false, follow: false \}/);
});

test("browser QA covers small Android viewport breakpoints", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /widths = \[320, 360, 375, 390, 412, 768, 1024, 1440\]/);
  assert.match(docs, /320, 360, 375, 390, 412, 768, 1024 y 1440/);
});


test("request interception behavior prevents remote writes and side-effecting local API GETs", async () => {
  const { runInNewContext } = await import("node:vm");
  const source = file(area + "qa/browser-smoke.mjs");
  const body = source.match(/await page\.route\("\*\*\/\*", async route => \{([\s\S]*?)\n    \}\);/);
  assert.ok(body, "The browser QA interception callback must be present");
  const cases = [
    { method: "GET", href: "http://localhost:3000/garciloga", expected: "continue" },
    { method: "GET", href: "http://localhost:3000/api/news/read", expected: "blocked-api-read" },
    { method: "POST", href: "http://localhost:3000/api/news/read", expected: "blocked-http-write" },
    { method: "GET", href: "https://assets.example/file.js", expected: "continue" },
    { method: "PATCH", href: "https://assets.example/events", expected: "blocked-http-write" }
  ];
  for (const { method, href, expected } of cases) {
    const report = { errors: [] };
    const actions = [];
    const context = {
      report, engine: "chromium", currentPath: "/garciloga/demo",
      url: new URL("http://localhost:3000"), URL
    };
    // Evaluate only the repo-owned callback inside an isolated VM. Every
    // request and abort/continue method is simulated; no network call exists.
    const guard = runInNewContext("(async route => {" + body[1] + "})", context, { timeout: 500 });
    const request = {
      request: () => ({ method: () => method, url: () => href }),
      abort: async reason => { actions.push("abort:" + reason); },
      continue: async () => { actions.push("continue"); }
    };
    await guard(request);
    const phase = report.errors[0]?.phase ?? (actions[0] === "continue" ? "continue" : "unknown");
    assert.equal(phase, expected, method + " " + href);
    assert.equal(actions.length, 1, "Only one network decision allowed");
    assert.equal(actions[0], expected === "continue" ? "continue" : "abort:blockedbyclient");
  }
});


test("demo restores selected area and clears stale decisions on browser history navigation", () => {
  const client = file(area + "demo/sandbox.tsx");
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(client, /window\.addEventListener\("popstate", restoreFromHistory\)/);
  assert.match(client, /window\.removeEventListener\("popstate", restoreFromHistory\)/);
  assert.match(client, /areas\.find\(candidate => candidate === query\.get\("area"\)\) \?\? "personas"/);
  assert.match(client, /setFilter\("Todo"\)/);
  assert.match(client, /setAnswer\(null\)/);
  assert.match(client, /setRevealed\(false\)/);
  assert.match(client, /window\.history\.pushState\(null/);
  assert.match(qa, /page\.goBack\(\)/);
  assert.match(qa, /page\.goForward\(\)/);
});

test("story restores its stage and resets perspective when browser Back or Forward is used", () => {
  const story = file(area + "recorrido/story.tsx");
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(story, /window\.addEventListener\("popstate", restoreFromHistory\)/);
  assert.match(story, /window\.removeEventListener\("popstate", restoreFromHistory\)/);
  assert.match(story, /STORY_STEPS\.findIndex\(item => item\.id === requested\)/);
  assert.match(story, /setActive\(restored === -1 \? 0 : restored\)/);
  assert.match(story, /setMode\("observacion"\)/);
  assert.match(story, /window\.history\.pushState\(null/);
  assert.match(qa, /searchParams\.get\("etapa"\), "equipo"/);
});


test("demo and story browser history transitions restore state without duplicates", async () => {
  const { runInNewContext } = await import("node:vm");
  function section(source, startMark, endMark) {
    const start = source.indexOf(startMark);
    assert.ok(start >= 0, "Expected handler start: " + startMark);
    const end = source.indexOf(endMark, start + startMark.length);
    assert.ok(end > start, "Expected handler end: " + endMark);
    return source.slice(start + startMark.length, end);
  }
  for (const isDemo of [true, false]) {
    const source = file(area + (isDemo ? "demo/sandbox.tsx" : "recorrido/story.tsx"));
    const names = isDemo ? ["personas", "relaciones", "formacion", "soporte"]
      : ["equipo", "cliente", "habilidades", "solucion"];
    const key = isDemo ? "area" : "etapa";
    const pathname = "/garciloga/" + (isDemo ? "demo" : "recorrido");
    const entries = ["?" + key + "=" + names[0]];
    const listeners = new Map();
    let cursor = 0;
    const window = {
      location: { pathname, search: entries[0], hash: "" },
      addEventListener: (name, fn) => listeners.set(name, fn),
      removeEventListener: name => listeners.delete(name)
    };
    window.history = {
      state: { reservedNextState: true },
      pushState: (state, _title, href) => {
        assert.equal(state, null, "Next.js must receive null and copy its own router state");
        const query = href.slice(href.indexOf("?")).split("#")[0];
        entries.splice(cursor + 1);
        entries.push(query);
        cursor++;
        window.location.search = query;
      },
      go: delta => {
        cursor += delta;
        assert.ok(cursor >= 0 && cursor < entries.length, "History cursor out of bounds");
        window.location.search = entries[cursor];
        listeners.get("popstate")?.();
      }
    };
    const state = isDemo
      ? { area: names[0], step: 0, filter: "Completado", answer: 1, revealed: true }
      : { active: 0, mode: "siguiente" };
    const setters = {
      setArea: x => { state.area = x; },
      setStep: x => { state.step = x; },
      setFilter: x => { state.filter = x; },
      setAnswer: x => { state.answer = x; },
      setRevealed: x => { state.revealed = x; },
      setActive: x => { state.active = x; },
      setMode: x => { state.mode = x; }
    };
    const effect = section(source, "  useEffect(() => {", "\n  }, []);");
    const choose = isDemo
      ? section(source, "  function choose(next: Area) {", "\n  }\n  function goToStep")
      : section(source, "  function selectStep(index: number) {", "\n  }\n\n  function onStageKey");
    const script = "function register(){" + effect + "}\n" +
      "function select(" + (isDemo ? "next" : "index") + "){" + choose + "}\n" +
      "({ register, select })";
    const context = {
      window, URLSearchParams, areas: names,
      DEMO_STEPS: names.map(area => ({ area })),
      STORY_STEPS: names.map(id => ({ id })),
      ...setters
    };
    const functions = runInNewContext(script, context, { timeout: 500 });
    functions.register();
    functions.select(isDemo ? names[1] : 1);
    assert.equal(entries.length, 2, "Selection must create one history entry");
    assert.equal(window.location.search, "?" + key + "=" + names[1]);
    window.history.go(-1);
    assert.equal(isDemo ? state.area : state.active, isDemo ? names[0] : 0);
    if (isDemo) {
      assert.equal(state.filter, "Todo");
      assert.equal(state.answer, null);
      assert.equal(state.revealed, false);
    } else {
      assert.equal(state.mode, "observacion");
    }
    window.history.go(1);
    assert.equal(isDemo ? state.area : state.active, isDemo ? names[1] : 1);
    functions.select(isDemo ? names[1] : 1);
    assert.equal(entries.length, 2, "Selecting the same item must not add another entry");
  }
});


test("native Next history navigation passes null to allow router search param synchronization", () => {
  const demo = file(area + "demo/sandbox.tsx");
  const story = file(area + "recorrido/story.tsx");
  for (const source of [demo, story]) {
    assert.match(source, /window\.history\.pushState\(null, ""/);
    assert.doesNotMatch(source, /window\.history\.pushState\(window\.history\.state/);
    assert.match(source, /window\.addEventListener\("popstate", restoreFromHistory\)/);
  }
});


test("demo and storyboard query parameters are validated before React keys are computed", () => {
  const demo = file(area + "demo/page.tsx");
  const story = file(area + "recorrido/page.tsx");
  assert.match(demo, /typeof query\.area === "string"/);
  assert.match(demo, /PRODUCT_AREAS\.some\(item => item\.id === query\.area\)/);
  assert.match(demo, /\? query\.area : "personas"/);
  assert.match(demo, /<DemoSandbox key=\{initialArea\} initialArea=\{initialArea\}/);
  assert.match(story, /typeof query\.etapa === "string"/);
  assert.match(story, /initialStoryIndex\(etapa\)/);
  assert.match(story, /STORY_STEPS\[initialIndex\]\.id/);
  assert.match(story, /<Storyboard key=\{initialStepId\} initialIndex=\{initialIndex\}/);
});

test("switching fictional examples strips foreign query parameters and fragments", () => {
  const demo = file(area + "demo/sandbox.tsx");
  const story = file(area + "recorrido/story.tsx");
  for (const source of [demo, story]) {
    assert.match(source, /new URLSearchParams\(\)/);
    assert.match(source, /const canonicalSearch = "\?" \+ /);
    assert.match(source, /window\.location\.search !== canonicalSearch \|\| window\.location\.hash/);
    assert.match(source, /window\.history\.pushState\(null, "", window\.location\.pathname \+ canonicalSearch\)/);
    assert.doesNotMatch(source, /new URLSearchParams\(window\.location\.search\);\s*(?:nextQuery|query)\.set/);
  }
});


test("navigation handlers strip unrelated parameters and fragments on valid selection", async () => {
  const { runInNewContext } = await import("node:vm");
  function section(source, first, last) {
    const start = source.indexOf(first);
    const finish = source.indexOf(last, start + first.length);
    assert.ok(start >= 0 && finish > start, first);
    return source.slice(start + first.length, finish);
  }
  for (const demo of [true, false]) {
    const source = file(area + (demo ? "demo/sandbox.tsx" : "recorrido/story.tsx"));
    const choices = demo ? ["personas", "relaciones", "formacion", "soporte"]
      : ["equipo", "cliente", "habilidades", "solucion"];
    const key = demo ? "area" : "etapa";
    const entries = ["?" + key + "=" + choices[0] + "&external=private"];
    let position = 0;
    const window = {
      location: { pathname: "/garciloga/" + (demo ? "demo" : "recorrido"),
        search: entries[0], hash: "#legacy-secret" }
    };
    window.history = {
      pushState: (state, _title, href) => {
        assert.equal(state, null);
        assert.doesNotMatch(href, /external|private|legacy-secret/i);
        entries.splice(position + 1);
        entries.push(href.slice(href.indexOf("?")));
        position++;
        window.location.search = entries[position];
        window.location.hash = "";
      }
    };
    const context = {
      window, URLSearchParams,
      DEMO_STEPS: choices.map(area => ({ area })),
      STORY_STEPS: choices.map(id => ({ id })),
      setArea: () => {}, setStep: () => {}, setFilter: () => {},
      setAnswer: () => {}, setRevealed: () => {},
      setActive: () => {}, setMode: () => {}
    };
    const fnBody = demo
      ? section(source, "  function choose(next: Area) {", "\n  }\n  function goToStep")
      : section(source, "  function selectStep(index: number) {", "\n  }\n\n  function onStageKey");
    const command = "function select(" + (demo ? "next" : "index") + "){" + fnBody + "}; select";
    const select = runInNewContext(command, context, { timeout: 500 });
    select(demo ? choices[1] : 1);
    assert.equal(window.location.search, "?" + key + "=" + choices[1]);
    assert.equal(window.location.hash, "");
    select(demo ? choices[1] : 1);
    assert.equal(entries.length, 2, "Canonical selection must not duplicate history");
  }
});

test("server demo deep-link normalization rejects unknown and repeated area values", async () => {
  const { runInNewContext } = await import("node:vm");
  const source = file(area + "demo/page.tsx");
  const start = source.indexOf("  const initialArea = ");
  const end = source.indexOf("\n  return <main", start);
  assert.ok(start >= 0 && end > start);
  const code = source.slice(start, end) + "\ninitialArea";
  const PRODUCT_AREAS = ["personas", "relaciones", "formacion", "soporte"].map(id => ({ id }));
  for (const [input, expected] of [
    ["soporte", "soporte"], ["extra", "personas"],
    [["personas", "soporte"], "personas"], [undefined, "personas"]
  ]) {
    assert.equal(runInNewContext(code, { query: { area: input }, PRODUCT_AREAS }, { timeout: 500 }),
      expected);
  }
});


test("browser QA fails on React console hydration problems without storing messages", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  assert.match(qa, /page\.on\("console", message =>/);
  assert.match(qa, /if \(message\.type\(\) !== "error"\) return/);
  assert.match(qa, /phase: "console-error"/);
  assert.match(qa, /"hydration" : "other"/);
  assert.doesNotMatch(qa, /report\.errors\.push\(\{[^}]*message\.text\(\)/);
});

test("browser QA treats broken same-origin scripts, styles and fonts as failures", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /page\.on\("response", response =>/);
  assert.match(qa, /\["script", "stylesheet", "font"\]\.includes\(type\)/);
  assert.match(qa, /response\.status\(\) < 400/);
  assert.match(qa, /new URL\(response\.url\(\)\)\.origin !== url\.origin/);
  assert.match(qa, /phase: "asset-http"/);
  assert.match(docs, /asset-http/);
});


test("QA browser event handlers classify console and broken first-party assets without leaking messages", async () => {
  const { runInNewContext } = await import("node:vm");
  const script = file(area + "qa/browser-smoke.mjs");
  function handler(event) {
    const expression = new RegExp('page\\.on\\("' + event + '", (\\w+) => \\{([\\s\\S]*?)\\n    \\}\\);');
    const match = script.match(expression);
    assert.ok(match, "Expected " + event + " listener");
    return "(" + match[1] + " => {" + match[2] + "})";
  }
  const report = { errors: [] };
  const context = {
    engine: "chromium", currentPath: "/garciloga/demo",
    report, url: new URL("http://localhost:3000"), URL
  };
  const log = runInNewContext(handler("console"), context, { timeout: 500 });
  const response = runInNewContext(handler("response"), context, { timeout: 500 });
  log({ type: () => "error", text: () => "Hydration failed because of secret ABC123" });
  log({ type: () => "warning", text: () => "Another hydration message" });
  log({ type: () => "error", text: () => "Hidden token ABC123" });
  assert.equal(report.errors.length, 2);
  assert.equal(report.errors[0].category, "hydration");
  assert.equal(report.errors[1].category, "other");
  function asset(type, status, origin = "http://localhost:3000") {
    return {
      request: () => ({ resourceType: () => type }), status: () => status,
      url: () => origin + "/asset?credential=ABC123"
    };
  }
  response(asset("script", 404));
  response(asset("stylesheet", 500));
  response(asset("font", 403));
  response(asset("script", 404, "https://cdn.example"));
  response(asset("document", 404));
  response(asset("script", 200));
  assert.equal(report.errors.length, 5);
  assert.deepEqual(report.errors.slice(2).map(x => x.resourceType), ["script", "stylesheet", "font"]);
  assert.ok(report.errors.slice(2).every(x => x.phase === "asset-http"));
  assert.doesNotMatch(JSON.stringify(report), /ABC123|credential=/);
});


test("browser QA always records per-engine setup and teardown failures before writing report", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const doc = file(area + "QA_BROWSER.md");
  assert.match(qa, /phase: "browser-context"/);
  assert.match(qa, /phase: "browser-close"/);
  assert.match(qa, /try \{ await browser\.close\(\); \}/);
  assert.match(qa, /await writeFile\(join\(directory, "results\.json"\)/);
  assert.match(doc, /browser-context/);
});


test("browser QA sanitizes all error messages, stacks, and dynamic API paths", () => {
  const qa = file(area + "qa/browser-smoke.mjs");
  const docs = file(area + "QA_BROWSER.md");
  assert.match(qa, /function safeFailureCategory\(error\)/);
  assert.match(qa, /if \(name === "AssertionError"\)/);
  assert.match(qa, /if \(name === "TimeoutError"\)/);
  assert.match(qa, /if \(name === "TargetClosedError"\)/);
  assert.match(qa, /phase: "route-check", category: safeFailureCategory\(error\)/);
  assert.match(qa, /phase: "interaction-check", category: safeFailureCategory\(error\)/);
  assert.match(qa, /phase: "browser-context", category: safeFailureCategory\(error\)/);
  assert.match(qa, /phase: "browser-close", category: safeFailureCategory\(error\)/);
  assert.match(qa, /phase: "launch", category: safeFailureCategory\(error\)/);
  assert.match(qa, /page\.on\("pageerror", error => runtimeErrors\.push\(\{ path: currentPath, category: safeFailureCategory\(error\)/);
  assert.doesNotMatch(qa, /error:\s*String\(error\)/);
  assert.doesNotMatch(qa, /endpoint:\s*destination\.pathname/);
  assert.match(docs, /puede contener identificadores privados/);
});

test("browser QA failure classification never returns a user-defined error name", async () => {
  const { runInNewContext } = await import("node:vm");
  const qa = file(area + "qa/browser-smoke.mjs");
  const start = qa.indexOf("function safeFailureCategory(error) {");
  const end = qa.indexOf("\n}\n", start);
  assert.ok(start >= 0 && end > start);
  const fn = runInNewContext("(" + qa.slice(start, end + 2) + ")", {}, { timeout: 500 });
  for (const [name, expected] of [
    ["AssertionError", "assertion"], ["TimeoutError", "timeout"],
    ["TargetClosedError", "browser-closed"], ["PRIVATE_TOKEN_123", "unexpected"],
    [undefined, "unexpected"]
  ]) {
    assert.equal(fn({ name }), expected);
  }
  assert.equal(fn("PRIVATE_TOKEN_123"), "unexpected");
  assert.equal(fn(null), "unexpected");
});


test("landing primary demo and narrative journey CTAs route to their advertised experiences", () => {
  const page = file(area + "page.tsx");
  assert.match(page, /href="\/garciloga\/demo" className=\{styles\.primaryAction\}>Explorar demo/);
  assert.match(page, /className=\{styles\.lightAction\} href="\/garciloga\/recorrido">Iniciar recorrido/);
  assert.doesNotMatch(page, /className=\{styles\.lightAction\} href="\/garciloga\/demo">Iniciar recorrido/);
});


test("unknown module slugs produce true HTTP 404 rather than streamed notFound with status 200", () => {
  const page = file(area + "modulos/[id]/page.tsx");
  assert.match(page, /export const dynamicParams = false;/);
  assert.match(page, /generateStaticParams\(\)/);
  assert.match(page, /PRODUCT_AREAS\.map\(area => \(\{ id: area\.id \}\)\)/);
  assert.match(page, /if \(!area\) notFound\(\)/);
});



test("QA proxy rejects unknown module paths before rendering without impacting support session handling", () => {
  const proxy = file("proxy.ts");
  assert.match(proxy, /const unknownModule=path\.match\(/);
  assert.match(proxy, /status:404/);
  assert.match(proxy, /NextResponse\.rewrite\(new URL\('\/garciloga\/ruta-no-encontrada',request\.url\)/);
  assert.ok(proxy.indexOf("SUPPORT_READ_ONLY") < proxy.indexOf("const unknownModule="));
  const routeRegex = /^\/garciloga\/modulos\/([^/]+)\/?$/;
  const known = /^(personas|relaciones|formacion|soporte)$/;
  for(const slug of ["personas","relaciones","formacion","soporte"])
    assert.equal(known.test(routeRegex.exec("/garciloga/modulos/"+slug)?.[1]||""),true);
  for(const slug of ["inexistente","administrador","PERSONAS","%2Fapi"])
    assert.equal(known.test(routeRegex.exec("/garciloga/modulos/"+slug)?.[1]||""),false);
});
