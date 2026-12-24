import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync, mkdtempSync, mkdirSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("F1 semantic layer loads after historical visual styles", () => {
  const layout = read("app/layout.tsx");
  assert.match(layout, /import "\.\/orbit-x-design-system\.css";/);
  assert.ok(layout.indexOf("orbit-x-design-system.css") > layout.indexOf("sala-espera-menu-legibility-20261024.css"));
});

test("F1 inherits approved self-hosted Inter and Outfit without changing branding", () => {
  const layout = read("app/layout.tsx");
  const tokens = read("lib/vivo-design.ts");
  const css = read("app/orbit-x-design-system.css");
  assert.match(layout, /@fontsource\/inter/);
  assert.match(layout, /@fontsource\/outfit/);
  assert.match(tokens, /"--fuente-cuerpo"/);
  assert.match(tokens, /"--fuente-titulo"/);
  assert.match(css, /--ox-font-body:\s*var\(--fuente-cuerpo\)/);
  assert.match(css, /--ox-font-heading:\s*var\(--fuente-titulo\)/);
  assert.doesNotMatch(css, /\.vivo-logo|\.animated-brand|\.brand-logo/);
});

test("F1 card tokens consume existing theme colors, not duplicate fixed palettes", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /--ox-ink:\s*var\(--vivo-text\)/);
  assert.match(css, /--ox-ink-secondary:\s*var\(--vivo-muted\)/);
  assert.match(css, /--ox-surface:\s*var\(--vivo-surface\)/);
  assert.match(css, /--g26-card-border:\s*var\(--ox-line\)/);
  assert.match(css, /--g26-shadow:\s*var\(--ox-shadow-card\)/);
  assert.match(css, /\[data-appearance="dark"\]\s+\.vivo-content/);
  assert.doesNotMatch(css, /!important/);
});

test("F1 changes only authenticated application content surfaces", () => {
  const css = read("app/orbit-x-design-system.css");
  const rules = css.match(/(?:^|\n)\s*html\[data-design="vivo"\][^{]*\{/g) ?? [];
  assert.ok(rules.length >= 7);
  for (const rule of rules) assert.match(rule, /\.vivo-content/);
  assert.doesNotMatch(css, /\.public-site|\.vivo-sidebar|@import/);
});

test("F1 has reduced-motion and high-contrast handling", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /prefers-reduced-motion:\s*no-preference/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /transition:\s*none/);
  assert.match(css, /forced-colors:\s*active/);
  assert.match(css, /CanvasText/);
});


test("F1 semantic headings retain special colors and muted styles stay scoped", () => {
  const css = read("app/orbit-x-design-system.css");
  const heading = css.match(/\.vivo-content :is\(h1, h2, h3, h4\)\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(heading, /font-family:\s*var\(--ox-font-heading\)/);
  assert.doesNotMatch(heading, /color\s*:/);
  assert.doesNotMatch(css, /\.vivo-content :is\(\.muted,/);
  assert.match(css, /\.vivo-content :is\(\.gx-kpi, \.inicio-kpi, \.orbit-panel\) :is\(/);
});

test("F1 cards expose keyboard focus regardless of animation setting", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.ok(css.indexOf("):focus-visible {") < css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(css, /outline:\s*3px solid var\(--vivo-focus/);
});

test("F1 read-only auditor detects only cross-file differing declarations", async () => {
  const {scanDeclarations, analyzeSources, auditRepository} = await import("../scripts/orbit-x-style-audit.mjs");
  const a = ".card {color:#111; border-radius:12px}";
  const b = ".card {color:#fff !important; border-radius:12px}";
  assert.equal(scanDeclarations(a,"old.css").length,2);
  const data = analyzeSources([{filename:"old.css",content:a},{filename:"new.css",content:b}]);
  assert.equal(data.important,1);
  assert.equal(data.collisionCandidates,1);
  assert.equal(data.hotspots[0].property,"color");
  // End-to-end CSS graph traversal is a separate CLI check on a full checkout.
  // This contract stays hermetic even when a repository copy is incomplete.
});


test("F1 avoids overriding inherited container theme foreground", () => {
  const css = read("app/orbit-x-design-system.css");
  const root = css.match(/html\[data-design="vivo"\] \.vivo-content\s*\{([^}]*)\}/)?.[1] ?? "";
  assert.match(root, /--ox-ink:\s*var\(--vivo-text\)/);
  assert.doesNotMatch(root, /^\s*color\s*:/m);
});


test("F1 parser preserves line numbers and excludes comments and @keyframes", async () => {
  const {scanDeclarations} = await import("../scripts/orbit-x-style-audit.mjs");
  const css = [
    "/* comment containing !important",
    "   and curly braces {} */",
    ".card {",
    "  color: #142b24;",
    "  background: url('data:image/svg+xml;a=b');",
    "}",
    "@keyframes shimmer { from { opacity: 0; } to { opacity: 1; } }"
  ].join("\n");
  const rules = scanDeclarations(css, "test.css");
  assert.equal(rules.length, 2);
  assert.equal(rules[0].line, 4);
  assert.equal(rules[0].property, "color");
  assert.equal(rules[1].property, "background");
  assert.equal(rules[1].value, "url('data:image/svg+xml;a=b')");
});

test("F1 cascade audit compares only equivalent @media contexts", async () => {
  const {analyzeSources, scanDeclarations} = await import("../scripts/orbit-x-style-audit.mjs");
  const light = "@media (prefers-color-scheme: light) { .card {color:#142b24;} }";
  const dark = "@media (prefers-color-scheme: dark) { .card {color:#eef6f2;} }";
  assert.equal(analyzeSources([{filename:"a.css",content:light},{filename:"b.css",content:dark}]).collisionCandidates,0);
  const combined = analyzeSources([
    {filename:"a.css",content:light},
    {filename:"b.css",content:"@media (prefers-color-scheme: light) { .card {color:#52665d;} }"}
  ]);
  assert.equal(combined.collisionCandidates,1);
  assert.match(combined.hotspots[0].context,/prefers-color-scheme: light/);
  assert.equal(scanDeclarations(dark,"dark.css")[0].context,"@media (prefers-color-scheme: dark)");
});

test("F1 audit counts only real !important declarations", async () => {
  const {analyzeSources} = await import("../scripts/orbit-x-style-audit.mjs");
  const result = analyzeSources([
    {filename:"old.css", content:"/* color: red !important; */ .card {color:blue !important;}"},
    {filename:"new.css", content:".card {color:green;}"}
  ]);
  assert.equal(result.important,1);
  assert.equal(result.collisionCandidates,1);
  assert.equal(result.hotspots[0].important,true);
});


test("F1 removes only the shadow/border duplicate from Executive legacy layer", () => {
  const old = read("app/executive-design-20261022.css");
  const unified = read("app/garciloga-unified-experience-20261024.css");
  const orbit = read("app/orbit-x-design-system.css");
  assert.doesNotMatch(old, /\.vivo-content \.card,\s*html\[data-design="vivo"\] \.vivo-content \.gx-panel\s*\{/);
  assert.match(old, /--vivo-theme-bg:\s*#F6F5F0/);
  assert.match(old, /--vivo-theme-bg:\s*#0B1512/);
  assert.match(old, /data-custom-palette="true"/);
  assert.match(unified, /:is\(\.card,\.gx-kpi,\.inicio-kpi,\.gx-panel/);
  assert.match(orbit, /border-color:\s*var\(--ox-line\)/);
  assert.match(orbit, /box-shadow:\s*var\(--ox-shadow-card\)/);
});


test("F1 reuses the canonical card radius without changing the Garciloga mark", () => {
  const css = read("app/orbit-x-design-system.css");
  const tokens = read("lib/vivo-design.ts");
  assert.match(tokens, /"--radio-tarjeta":\s*"12px"/);
  assert.match(css, /--ox-radius-card:\s*var\(--radio-tarjeta,\s*12px\)/);
  assert.doesNotMatch(css, /\.vivo-logo|\.g-brand-motion|\.brand-logo/);
});

test("F1 WCAG contrast math is deterministic and rejects unsupported colors", async () => {
  const {luminance, contrastRatio} = await import("../scripts/orbit-x-contrast-audit.mjs");
  assert.equal(luminance("#000000"), 0);
  assert.equal(luminance("#FFFFFF"), 1);
  assert.ok(Math.abs(contrastRatio("#000000", "#ffffff") - 21) < 1e-8);
  assert.equal(contrastRatio("#142b24", "#142b24"), 1);
  assert.throws(() => contrastRatio("transparent", "#ffffff"), TypeError);
  assert.throws(() => contrastRatio("#fff", "#ffffff"), TypeError);
});

test("F1 approved Executive light/dark palette passes 14 contrast gates", async () => {
  const {loadExecutivePalette, auditExecutiveContrast} =
    await import("../scripts/orbit-x-contrast-audit.mjs");
  const loaded = loadExecutivePalette(fileURLToPath(new URL("../", import.meta.url)));
  const result = auditExecutiveContrast(loaded);
  assert.equal(result.total, 14);
  assert.equal(result.passed, 14, JSON.stringify(result.checks.filter((item) => !item.pass)));
  assert.equal(result.failed, 0);
  assert.equal(result.checks.filter((item) => item.minimum === 4.5).length, 10);
  assert.equal(result.checks.filter((item) => item.minimum === 3).length, 4);
});

test("F1 contrast audit catches regressions instead of always reporting PASS", async () => {
  const {loadExecutivePalette, auditExecutiveContrast} =
    await import("../scripts/orbit-x-contrast-audit.mjs");
  const loaded = loadExecutivePalette(fileURLToPath(new URL("../", import.meta.url)));
  const broken = auditExecutiveContrast({
    ...loaded,
    colors: {...loaded.colors, mutedLight: loaded.colors.cardLight}
  });
  assert.ok(broken.failed >= 1);
  assert.ok(broken.checks.some((item) => item.label === "light muted / card" && !item.pass));
});


test("F1 keyboard focus respects custom palette token before default focus color", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /outline:\s*3px solid var\(--vivo-focus,\s*var\(--ds-focus/);
  assert.match(read("lib/vivo-design.ts"), /"--vivo-focus"/);
  assert.match(read("app/custom-appearance.css"), /--vivo-focus,var\(--user-accent\)/);
});

test("F1 resolved custom palette validates 24 light/dark contrast relationships", async () => {
  const {auditResolvedPalette} = await import("../scripts/orbit-x-contrast-audit.mjs");
  const mode = {
    bg: "#ffffff", surface: "#ffffff", text: "#000000", muted: "#000000",
    sidebar: "#000000", "sidebar-text": "#ffffff", "sidebar-muted": "#ffffff",
    primary: "#000000", "button-text": "#ffffff", accent: "#000000",
    "selected-text": "#ffffff", selection: "#000000",
    "selection-text": "#ffffff", "alert-bg": "#ffffff", "alert-text": "#000000",
    focus: "#000000"
  };
  const report = auditResolvedPalette({light: mode, dark: mode});
  assert.equal(report.total, 24);
  assert.equal(report.passed, 24);
  assert.equal(report.failed, 0);
});

test("F1 custom palette audit reports weak colors and rejects unresolved overrides", async () => {
  const {auditResolvedPalette} = await import("../scripts/orbit-x-contrast-audit.mjs");
  const good = {
    bg: "#ffffff", surface: "#ffffff", text: "#000000", muted: "#000000",
    sidebar: "#000000", "sidebar-text": "#ffffff", "sidebar-muted": "#ffffff",
    primary: "#000000", "button-text": "#ffffff", accent: "#000000",
    "selected-text": "#ffffff", selection: "#000000",
    "selection-text": "#ffffff", "alert-bg": "#ffffff", "alert-text": "#000000",
    focus: "#000000"
  };
  const result = auditResolvedPalette({light: good, dark: {...good, muted: "#ffffff"}});
  assert.equal(result.failed, 2);
  assert.ok(result.checks.some((check) => check.label === "dark muted / card" && !check.pass));
  assert.throws(() => auditResolvedPalette({light: {text: "#000000"}, dark: good}), TypeError);
});

test("F1 print and user high contrast remove elevation without hiding content", () => {
  const css = read("app/orbit-x-design-system.css");
  assert.match(css, /@media \(prefers-contrast: more\)/);
  assert.match(css, /--ox-line:\s*color-mix\(in srgb, var\(--ox-ink\) 42%/);
  assert.match(css, /@media print\s*\{[\s\S]*?box-shadow:\s*none/);
  assert.match(read("app/custom-appearance.css"), /@media \(forced-colors: active\)\s*\{[\s\S]*?outline-color:\s*Highlight\s*!important/);
  assert.doesNotMatch(css, /!important/);
});


test("F1 test harness resolves real filesystem paths with fileURLToPath", () => {
  const root = fileURLToPath(new URL("../", import.meta.url));
  assert.ok(typeof root === "string" && root.length > 2);
  assert.match(readFileSync(new URL("../app/layout.tsx", import.meta.url), "utf8"), /orbit-x-design-system\.css/);
});


test("F1 stronger borders override the dark-theme token inside prefers-contrast", () => {
  const css = read("app/orbit-x-design-system.css");
  const media = css.match(/@media \(prefers-contrast: more\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(media, /html\[data-design="vivo"\]\[data-appearance="dark"\] \.vivo-content/);
  assert.match(media, /--ox-line:\s*color-mix\(in srgb, var\(--ox-ink\) 42%/);
});


test("F1 forced-colors focus outranks historical user-palette important rule", () => {
  const legacy = read("app/custom-appearance.css");
  const baseFocus = /html\[data-design="vivo"\] :focus-visible,[^{]+\{outline-color:var\(--vivo-focus,var\(--user-accent\)\) !important\}/;
  assert.match(legacy, baseFocus, "the original custom focus preference remains intact");
  const forced = legacy.match(/@media \(forced-colors: active\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(forced, /html\[data-design="vivo"\] \.vivo-content :focus-visible\s*\{/);
  assert.match(forced, /outline-color:\s*Highlight !important/);
  assert.doesNotMatch(forced, /vivo-logo|brand-logo|public-site/);
  const orbit = read("app/orbit-x-design-system.css");
  assert.doesNotMatch(orbit, /outline-color:\s*Highlight/);
});


test("F1 splits selector lists only at top-level commas", async () => {
  const {splitSelectorList} = await import("../scripts/orbit-x-style-audit.mjs");
  assert.deepEqual(splitSelectorList('.card, .gx-panel, :is(.inicio-card, .orbit-panel)'),
    ['.card', '.gx-panel', ':is(.inicio-card, .orbit-panel)']);
  assert.deepEqual(splitSelectorList('[data-title="old,new"], .card\\,legacy, .gx-kpi'),
    ['[data-title="old,new"]', '.card\\,legacy', '.gx-kpi']);
});

test("F1 detects grouped selector conflicts while ignoring commas within :is()", async () => {
  const {analyzeSources} = await import("../scripts/orbit-x-style-audit.mjs");
  const report = analyzeSources([
    {filename:"legacy.css", content:".card, .gx-panel { color: #111; }"},
    {filename:"orbit.css", content:".gx-panel { color: #fff; }"}
  ]);
  assert.equal(report.collisionCandidates,1);
  assert.equal(report.hotspots[0].selector,".gx-panel");
  const groupedPseudo = analyzeSources([
    {filename:"legacy.css",content:":is(.card, .gx-panel) { color: #111; }"},
    {filename:"orbit.css",content:".gx-panel { color: #fff; }"}
  ]);
  assert.equal(groupedPseudo.collisionCandidates,0,
    "a matching element is not proof of identical CSS selectors");
});


test("F1 CSS comments in URL strings remain literal and line evidence stable", async () => {
  const {scanDeclarations} = await import("../scripts/orbit-x-style-audit.mjs");
  const rules = scanDeclarations(
    '/* first comment */\n.card {background:url("data:image/svg+xml;/*literal*/img");}\n/* last comment */',
    "fixture.css"
  );
  assert.equal(rules.length, 1);
  assert.equal(rules[0].line, 2);
  assert.equal(rules[0].value, 'url("data:image/svg+xml;/*literal*/img")');
});

test("F1 importer ignores commented and stringified CSS imports and de-duplicates cycles", async () => {
  const {collectStyles, auditRepository} = await import("../scripts/orbit-x-style-audit.mjs");
  const root = mkdtempSync(join(tmpdir(), "orbit-x-f1-audit-"));
  const app = join(root, "app");
  try {
    mkdirSync(app);
    writeFileSync(join(app, "layout.tsx"), 'import "./globals.css";\n');
    writeFileSync(join(app, "globals.css"),
      '@import "./one.css";\n@import "./one.css";\n/* @import "./ghost.css"; */\n');
    writeFileSync(join(app, "one.css"),
      '@import "./two.css";\n.card {color:#111;content:"@import \\\\"./ghost.css\\\\";";}\n');
    writeFileSync(join(app, "two.css"),
      '@import "./one.css";\n/* @import "./ghost.css"; */\n.card {color:#fff;}\n');
    const graph = collectStyles(root);
    assert.equal(graph.directLayoutImports, 1);
    assert.equal(graph.cssImports, 4);
    assert.equal(graph.sources.length, 3);
    const report = auditRepository(root);
    assert.equal(report.collisionCandidates, 1);
  } finally {
    rmSync(root, {recursive:true, force:true});
  }
});


test("F1 distinguishes CSS @scope contexts instead of inventing collisions", async () => {
  const {analyzeSources, scanDeclarations} = await import("../scripts/orbit-x-style-audit.mjs");
  const sources = [
    {filename:"company.css",content:"@scope (.company) { .card { color:#111; } }"},
    {filename:"personal.css",content:"@scope (.personal) { .card { color:#fff; } }"}
  ];
  const separate = analyzeSources(sources);
  assert.equal(separate.collisionCandidates, 0);
  const scoped = scanDeclarations(sources[0].content, "company.css");
  assert.equal(scoped[0].context, "@scope (.company)");
  const sameScope = analyzeSources([
    sources[0],
    {filename:"other.css",content:"@scope (.company) { .card { color:#fff; } }"}
  ]);
  assert.equal(sameScope.collisionCandidates, 1);
});

test("F1 tracks nested selector parent to prevent unrelated collisions", async () => {
  const {scanDeclarations, analyzeSources} = await import("../scripts/orbit-x-style-audit.mjs");
  const one = ".team { .status { color:#111; } }";
  const two = ".person { .status { color:#fff; } }";
  assert.equal(analyzeSources([
    {filename:"team.css",content:one}, {filename:"person.css",content:two}
  ]).collisionCandidates, 0);
  const nested = scanDeclarations(one,"team.css");
  assert.equal(nested[0].selector, ".status");
  assert.equal(nested[0].nestingPath, ".team");
  const collision = analyzeSources([
    {filename:"team.css",content:one},
    {filename:"another.css",content:".team { .status { color:#fff; } }"}
  ]);
  assert.equal(collision.collisionCandidates, 1);
  assert.equal(collision.hotspots[0].nestingPath, ".team");
});


test("F1 stylesheet graph ignores commented TSX imports without needing historical CSS", async () => {
  const {auditRepository} = await import("../scripts/orbit-x-style-audit.mjs");
  const root = mkdtempSync(join(tmpdir(), "orbit-x-f1-layout-"));
  try {
    mkdirSync(join(root, "app"));
    writeFileSync(join(root, "app", "layout.tsx"),
      '/*\nimport "./ghost-block.css";\n*/\n' +
      '// import "./ghost-line.css";\n' +
      'const fixture = \'import "./ghost-string.css";\';\n' +
      'import "./globals.css";\n');
    writeFileSync(join(root, "app", "globals.css"), '.card { color:#142b24; }\n');
    const report = auditRepository(root);
    assert.equal(report.cssFiles, 1);
    assert.equal(report.directLayoutImports, 1);
    assert.equal(report.cssImports, 0);
    assert.equal(report.collisionCandidates, 0);
  } finally {
    rmSync(root, {recursive:true, force:true});
  }
});

test("F1 repository CSS import declarations retain their Orbit X integration contract", () => {
  const layout = read("app/layout.tsx");
  const globals = read("app/globals.css");
  const layoutCss = [...layout.matchAll(/^[\t ]*import[\t ]+["'](\.\/[^"']+\.css)["'][\t ]*;?/gm)];
  const importedCss = [...globals.matchAll(/^[\t ]*@import[\t ]+["'](\.\/[^"']+\.css)["'][\t ]*;/gm)];
  assert.ok(layoutCss.length >= 44);
  assert.ok(importedCss.length >= 24);
  // Later dated Orbit X refinements (#297+) and the scoped presence layer may follow the design system.
  const names = layoutCss.map(m => m[1]);
  const at = names.indexOf("./orbit-x-design-system.css");
  assert.ok(at >= 0);
  // Approved later layers only: dated refinements, the shared design system, the UI library and named owners.
  // A new undated stylesheet must be added here on purpose.
  const approved = /^\.\/(orbit-x-[a-z0-9-]+|[a-z][a-z0-9-]+-2026\d{4}|visual-2-2-[a-z-]+|(design-system|ui|horizonte)\/[a-z0-9-]+|presence|announcements|workspace-public-surface|pocket-employee-shell|app-mercury|journey-emerald-identity)\.css$/;
  for (const later of names.slice(at + 1)) assert.match(later, approved);
});


test("F1 consolidates shadowed Executive radii without changing logo or the final cascade", async () => {
 const layout=read("app/layout.tsx");
 const structure=read("app/executive-structure-20261022.css");
 const refinement=read("app/executive-refinement.css");
 const unified=read("app/garciloga-unified-experience-20261024.css");
 const orbit=read("app/orbit-x-design-system.css");
 const {scanDeclarations} = await import("../scripts/orbit-x-style-audit.mjs");
 const a=scanDeclarations(structure,"executive-structure");
 const b=scanDeclarations(refinement,"executive-refinement");
 const same=(rules,selector)=>rules.filter(d=>
  d.selector==='html[data-design="vivo"] '+selector
  &&d.property==="border-radius"&&d.context==="");
 assert.equal(same(a,".gx-kpi").length,0,"old KPI radius should not conflict with the later rule");
 assert.equal(same(a,".gx-mission").length,0,"old mission radius should not conflict with the later rule");
 assert.deepEqual(same(b,".gx-kpi").map(d=>d.value),["12px"]);
 assert.deepEqual(same(b,".gx-mission").map(d=>d.value),["12px"]);
 const order=["executive-structure-20261022.css","executive-refinement.css",
  "garciloga-unified-experience-20261024.css","orbit-x-design-system.css"].map(x=>layout.indexOf(x));
 assert.ok(order.every(x=>x>=0),"all cascade owners must be imported");
 assert.ok(order.every((x,i)=>i===0||x>order[i-1]),"owners must load in stable precedence order");
 assert.match(unified,/--g26-card-radius:/);
 assert.ok(orbit.includes("--ox-radius-card: var(--radio-tarjeta"));
 assert.ok(structure.includes('html[data-design="vivo"] .vivo-sidebar .vivo-logo, html[data-design="vivo"] .vivo-logo { font-family: var(--exec-serif)'),
  "historical Garciloga logo treatment is out of scope");
});


test("F1 distinguishes identical CSS declarations from true conflicts before proposing removal", async () => {
 const {analyzeSources}=await import("../scripts/orbit-x-style-audit.mjs");
 const result=analyzeSources([
  {filename:"legacy.css",content:'.card{color:#142b24;box-shadow:none;} @media(max-width:700px){.card{color:blue}}'},
  {filename:"new.css",content:'.card{color:#142b24;box-shadow:0 2px 8px #000;} @media(max-width:700px){.card{color:red}}'},
  {filename:"dark.css",content:'@media(prefers-color-scheme:dark){.card{color:#142b24}}'},
 ]);
 assert.equal(result.repeatedValueCandidates,1);
 assert.equal(result.repeatedValueHotspots[0].property,"color");
 assert.equal(result.repeatedValueHotspots[0].value,"#142b24");
 assert.deepEqual(result.repeatedValueHotspots[0].files,["legacy.css","new.css"]);
 assert.equal(result.collisionCandidates,2,"different shadow and media color remain separate conflicts");
 const noFalse=analyzeSources([
  {filename:"x.css",content:".card{color:green!important;}"},
  {filename:"y.css",content:".card{color:green;}"}
 ]);
 assert.equal(noFalse.repeatedValueCandidates,0,"different importance must never be auto-deduplicated");
 assert.equal(noFalse.collisionCandidates,1,"importance is a real priority difference and remains a review candidate");
});


test("F1 Executive focus contrasts with canvas and card in both themes", async () => {
  const {loadExecutivePalette, auditExecutiveContrast} =
    await import("../scripts/orbit-x-contrast-audit.mjs");
  const palette = loadExecutivePalette(fileURLToPath(new URL("../", import.meta.url)));
  const result = auditExecutiveContrast(palette);
  assert.equal(result.total, 14);
  assert.ok(result.checks.some(c => c.label === "light focus / canvas" && c.pass));
  assert.ok(result.checks.some(c => c.label === "dark focus / canvas" && c.pass));
  const bad = auditExecutiveContrast({...palette, lightFocus:palette.colors.canvasLight});
  assert.ok(bad.checks.some(c => c.label === "light focus / canvas" && !c.pass));
});

test("F1 custom focus remains visible on canvas independently of card contrast", async () => {
  const {auditResolvedPalette} = await import("../scripts/orbit-x-contrast-audit.mjs");
  const light = {
    bg:"#ffffff",surface:"#ffffff",text:"#000000",muted:"#000000",
    sidebar:"#000000","sidebar-text":"#ffffff","sidebar-muted":"#ffffff",
    primary:"#000000","button-text":"#ffffff",accent:"#000000",
    "selected-text":"#ffffff",selection:"#000000","selection-text":"#ffffff",
    "alert-bg":"#ffffff","alert-text":"#000000",focus:"#000000"
  };
  const report = auditResolvedPalette({light,dark:{...light,surface:"#000000",focus:"#ffffff"}});
  assert.equal(report.total, 24);
  assert.ok(report.checks.some(c => c.label === "dark focus / canvas" && !c.pass));
  assert.ok(report.checks.some(c => c.label === "dark focus / card" && c.pass));
});


test("F1 delegates legacy accents and public dark foregrounds to later custom palette layer", async () => {
 const globals=read("app/globals.css");
 const vivo=read("app/vivo.css");
 const custom=read("app/custom-appearance.css");
 const {scanDeclarations,splitSelectorList,analyzeSources} =
  await import("../scripts/orbit-x-style-audit.mjs");
 assert.ok(globals.indexOf('@import "./vivo.css"')>=0);
 assert.ok(globals.indexOf('@import "./custom-appearance.css"')>
  globals.indexOf('@import "./vivo.css"'),
  "the configurable foreground owner must load after the legacy fallback");
 const baseRules=scanDeclarations(vivo,"vivo.css");
 const customRules=scanDeclarations(custom,"custom-appearance.css");
 const selectorColor=(rules,selector)=>
  rules.filter(rule=>rule.property==="color"&&rule.context===""&&
   splitSelectorList(rule.selector).includes('html[data-design="vivo"] '+selector));
 const selectorBackground=(rules,selector)=>
  rules.filter(rule=>rule.property==="background"&&rule.context===""&&
   splitSelectorList(rule.selector).includes('html[data-design="vivo"] '+selector));
 for(const selector of [".btn.accent",".vivo-kpis .accent",".public-dark"]){
  assert.equal(selectorColor(baseRules,selector).length,0,
   selector+" legacy color should not compete with user-palette layer");
  assert.equal(selectorColor(customRules,selector).length,1,
   selector+" must still receive a configurable, non-empty foreground");
  assert.equal(selectorBackground(baseRules,selector).length,1,
   selector+" background stays unchanged");
 }
 assert.equal(selectorColor(customRules,".btn.accent")[0].value,
  "var(--vivo-selected-text,var(--vivo-sidebar))");
 assert.equal(selectorColor(customRules,".vivo-kpis .accent")[0].value,
  "var(--vivo-selected-text,var(--vivo-sidebar))");
 assert.equal(selectorColor(customRules,".public-dark")[0].value,
  "var(--vivo-sidebar-text,#fff)");
 const targeted=analyzeSources([
  {filename:"vivo.css",content:vivo},
  {filename:"custom-appearance.css",content:custom}
 ]);
 for(const selector of [".btn.accent",".vivo-kpis .accent",".public-dark"]){
  assert.ok(!targeted.hotspots.some(h=>h.selector==='html[data-design="vivo"] '+selector&&h.property==="color"),
   selector+" was fully reconciled");
 }
});


test("F1 CSS evidence includes exact source lines, values and a bounded reviewer sample", async () => {
 const {analyzeSources}=await import("../scripts/orbit-x-style-audit.mjs");
 const conflict=analyzeSources([
  {filename:"base.css",content:".card {\n color: #123456;\n}"},
  {filename:"override.css",content:"/* comment */\n.card {\n color: #abcdef !important;\n}"}
 ]);
 assert.equal(conflict.collisionCandidates,1);
 assert.deepEqual(conflict.hotspots[0].locations,[
  {filename:"base.css",line:2,value:"#123456",important:false},
  {filename:"override.css",line:3,value:"#abcdef !important",important:true}
 ]);
 assert.equal(conflict.hotspots[0].locationsTruncated,false);
 const repeated=analyzeSources([
  {filename:"first.css",content:".card {\n border-radius: 12px;\n}"},
  {filename:"second.css",content:"/* legacy */\n.card {border-radius: 12px;}"}
 ]);
 assert.equal(repeated.repeatedValueCandidates,1);
 assert.deepEqual(repeated.repeatedValueHotspots[0].locations.map(x=>x.line),[2,2]);
 assert.ok(repeated.repeatedValueHotspots[0].locations.every(x=>x.value==="12px"));
 const large=analyzeSources(Array.from({length:18},(_,i)=>({
  filename:"legacy-"+i+".css",content:".card{opacity:1}"
 })));
 assert.equal(large.repeatedValueCandidates,1);
 assert.equal(large.repeatedValueHotspots[0].occurrences,18);
 assert.equal(large.repeatedValueHotspots[0].locations.length,16);
 assert.equal(large.repeatedValueHotspots[0].locationsTruncated,true);
});


test("F1 interactive workspace controls have a visible keyboard focus outline", () => {
  const css = read("app/orbit-x-design-system.css");
  const rule = css.match(/html\[data-design="vivo"\] \.vivo-content :is\(\s*a\[href\],[\s\S]*?\):focus-visible\s*\{([^}]*)\}/)?.[0] ?? "";
  for (const part of ['a[href]','button','input','select','textarea','summary',
    '[role="button"]','[role="tab"]','[role="switch"]','[tabindex]:not([tabindex="-1"])']) {
    assert.ok(rule.includes(part), "Missing keyboard target: "+part);
  }
  assert.match(rule, /outline:\s*3px solid var\(--vivo-focus/);
  assert.match(rule, /outline-offset:\s*3px/);
  assert.doesNotMatch(rule, /!important|\.public-site|\.vivo-logo/);
});

test("F1 general workspace focus is independent of animations and uses system forced-colors", () => {
  const css = read("app/orbit-x-design-system.css");
  const controls = css.indexOf('html[data-design="vivo"] .vivo-content :is(\n  a[href], button');
  assert.ok(controls > 0 && controls < css.indexOf("@media (prefers-reduced-motion: no-preference)"));
  assert.match(read("app/custom-appearance.css"), /@media \(forced-colors: active\)[\s\S]*?\.vivo-content :focus-visible[\s\S]*?outline-color:\s*Highlight !important/);
});


test("F1 Chromium color parity fixture is offline and checks all three palette modes", () => {
 const script=read("scripts/orbit-x-browser-color-cascade-check.mjs");
 assert.match(script,/readFileSync\(new URL\('\.\.\/app\/vivo\.css'/);
 assert.match(script,/readFileSync\(new URL\('\.\.\/app\/custom-appearance\.css'/);
 assert.match(script,/for\(const width of \[375,1280\]\)/);
 for(const name of ["light","dark","custom"])
  assert.ok(script.includes("name:'"+name+"'"),"Missing resolved palette: "+name);
 for(const name of ["accent","kpi","dark-surface"])
  assert.ok(script.includes(name+":")||script.includes("'"+name+"':"),
   "Missing surface: "+name);
 assert.match(script,/route\('\*\*\/\*',route=>route\.abort\(\)\)/);
 assert.match(script,/assert\.equal\(after\[id\]\[property\],before\[id\]\[property\]/);
 assert.match(script,/assert\.equal\(after\[id\]\[property\],colorRgb\(mode\.colors\[paletteField\]\)/);
 assert.doesNotMatch(script,/fetch\(|createClient\(|process\.env\.(?:SUPABASE|STRIPE|GITHUB_TOKEN)|https:\/\//i);
});


test("F1 ignores CSS import-looking text inside TSX templates", async () => {
  const {collectStyles,stripTsxImportsNoisePreservingLines} =
    await import("../scripts/orbit-x-style-audit.mjs");
  const root = mkdtempSync(join(tmpdir(), "orbit-x-f1-template-"));
  try {
    mkdirSync(join(root,"app"));
    const tick = String.fromCharCode(96);
    const layout = [
      '/* import "./false-block.css"; */',
      'const fixture = '+tick,
      'import "./false-template.css";',
      tick+';',
      'const text = "escaped tick '+tick+' inside normal string";',
      '// import "./false-line.css";',
      'import "./globals.css";'
    ].join("\n");
    writeFileSync(join(root,"app","layout.tsx"),layout);
    writeFileSync(join(root,"app","globals.css"),".card {color:#142b24;}");
    const clean = stripTsxImportsNoisePreservingLines(layout);
    assert.equal(clean.length,layout.length);
    assert.equal(clean.split("\n").length,layout.split("\n").length);
    assert.ok(clean.includes('import "./globals.css";'));
    assert.doesNotMatch(clean,/false-template|false-block|false-line/);
    const graph = collectStyles(root);
    assert.equal(graph.directLayoutImports,1);
    assert.equal(graph.sources.length,1);
  } finally {rmSync(root,{recursive:true,force:true});}
});


test("F1 selected sidebar link respects custom color and safe fallback without hardcoded mobile white",async()=>{
 const layout=read("app/layout.tsx");
 const globals=read("app/globals.css");
 const custom=read("app/custom-appearance.css");
 const structure=read("app/executive-structure-20261022.css");
 const unified=read("app/garciloga-unified-experience-20261024.css");
 const {scanDeclarations,splitSelectorList}=await import("../scripts/orbit-x-style-audit.mjs");
 const target='html[data-design="vivo"] .vivo-sidebar nav a[aria-current="page"]';
 const value=(sheet,file,property)=>scanDeclarations(sheet,file)
  .filter(d=>d.property===property&&d.context===""&&splitSelectorList(d.selector).includes(target))
  .map(d=>d.value);
 assert.ok(globals.indexOf('@import "./custom-appearance.css"')>globals.indexOf('@import "./vivo.css"'));
 assert.ok(layout.indexOf('executive-structure-20261022.css')>layout.indexOf('globals.css'));
 assert.equal(value(structure,"executive-structure.css","color").length,0,
  "later legacy file must never force white over a custom selected-text color");
 assert.deepEqual(value(structure,"executive-structure.css","background"),["var(--vivo-sidebar-card)"]);
 assert.deepEqual(value(custom,"custom-appearance.css","color"),
  ["var(--vivo-selected-text,var(--vivo-sidebar-text,#fff))"]);
 assert.match(unified,/color:var\(--vivo-sidebar-text,#fff\)/,
  "desktop contrast remains with its existing later Unified rule");
 assert.match(structure,/\.vivo-sidebar \.vivo-logo, html\[data-design="vivo"\] \.vivo-logo/,
  "brand font and logo are unchanged");
});


test("F1 selected navigation browser fixture compares computed CSS without remote calls",()=>{
 const script=read("scripts/orbit-x-browser-active-nav-check.mjs");
 assert.match(script,/chromium\.launch/);
 assert.match(script,/getComputedStyle\(element\)/);
 assert.match(script,/page\.route\('\*\*\/\*',route=>route\.abort\(\)\)/);
 assert.match(script,/for\(const width of \[375,1280\]\)/);
 assert.match(script,/selected:'#ffe1ae'/);
 assert.match(script,/sidebarText:'#ecf5f0'/);
 assert.match(script,/originalHardcode/);
 assert.match(script,/assert\.notEqual\(current\.color,old\.color/);
 assert.match(script,/assert\.equal\(current\.background,old\.background/);
 assert.match(script,/assert\.equal\(current\.shadow,old\.shadow/);
 assert.doesNotMatch(script,/fetch\(|https:\/\/|createClient\(|writeFileSync|process\.env\.(?:SUPABASE|STRIPE|GITHUB_TOKEN)/);
});


test("F1 system border wins against important custom-card edges in forced colors", () => {
  const custom = read("app/custom-appearance.css");
  const orbit = read("app/orbit-x-design-system.css");
  assert.match(custom,/html\[data-design="vivo"\]\[data-custom-palette="true"\] \.card \{border:1px solid var\(--borde\) !important\}/);
  const forced = custom.match(/@media \(forced-colors: active\)\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";
  assert.match(forced,/html\[data-design="vivo"\]\[data-custom-palette="true"\] \.vivo-content \.card\s*\{\s*border:\s*1px solid CanvasText !important/);
  assert.match(forced,/outline-color:\s*Highlight !important/);
  assert.doesNotMatch(forced,/\.vivo-logo|\.public-site/);
  assert.match(orbit,/@media \(forced-colors: active\)/);
  const browser = read("scripts/orbit-x-browser-focus-check.mjs");
  assert.match(browser,/border:3px dashed var\(--borde\) !important/);
  assert.match(browser,/getComputedStyle\(el\)\.borderTopWidth/);
  assert.match(browser,/getComputedStyle\(el\)\.borderTopStyle/);
});
