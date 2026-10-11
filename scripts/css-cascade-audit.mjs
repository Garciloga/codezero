// Finds declarations that can never apply because a later rule with the *same*
// selector, in the *same* at-rule context, sets the *same* property.
// Identical selector => identical specificity, so source order alone decides.
// Usage: node scripts/css-cascade-audit.mjs          (report only)
//        node scripts/css-cascade-audit.mjs --write  (remove the dead declarations)
// postcss is resolved from Next's dependency tree; this is a maintenance tool, not part of the build.
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";

const dir = "app";
const write = process.argv.includes("--write");
const entry = fs.readFileSync(path.join(dir, "globals.css"), "utf8");
const imported = [...entry.matchAll(/@import\s+"\.\/([^"]+)";/g)].map((m) => m[1]);
const layoutSource = fs.readFileSync(path.join(dir, "layout.tsx"), "utf8");
const fromLayout = [...layoutSource.matchAll(/import\s+"\.\/([\w.-]+\.css)";/g)].map((m) => m[1]);
// Cascade order: globals' imports, globals' own rules, then the layout's other sheets.
const order = [...imported, ...fromLayout];
if (!order.includes("globals.css")) throw new Error("globals.css must be imported by the layout");

// A later value the browser may reject leaves the earlier one as the fallback: keep those.
const risky = /color-mix\(|oklch\(|oklab\(|lch\(|\d[dsl]v[hw]\b|anchor\(|light-dark\(|@container|-webkit-|-moz-/;
const skipAt = new Set(["keyframes", "font-face", "property", "page", "counter-style"]);
const context = (node) => {
  const chain = [];
  for (let p = node.parent; p && p.type !== "root"; p = p.parent) {
    if (p.type === "atrule") { if (skipAt.has(p.name.replace(/^-\w+-/, ""))) return null; chain.unshift(`@${p.name} ${p.params.replace(/\s+/g, " ").trim()}`); }
    else if (p.type === "rule") return null; // nested rules: out of scope
  }
  return chain.join(" > ");
};

const roots = new Map();
const seen = new Map();
const dead = [];
for (const file of order) {
  const root = postcss.parse(fs.readFileSync(path.join(dir, file), "utf8"), { from: file });
  roots.set(file, root);
  root.walkRules((rule) => {
    const ctx = context(rule);
    if (ctx === null) return;
    const selector = rule.selector.replace(/\s+/g, " ").trim();
    rule.each((decl) => {
      if (decl.type !== "decl") return;
      const key = `${ctx}|${selector}|${decl.prop}`;
      const list = seen.get(key) ?? [];
      for (const earlier of list) {
        if (earlier.dead || earlier.decl.parent === rule) continue;
        const wins = decl.important || !earlier.decl.important;
        if (wins && !risky.test(decl.value)) { earlier.dead = true; dead.push({ ...earlier, by: file }); }
      }
      list.push({ decl, file, dead: false });
      seen.set(key, list);
    });
  });
}

const perFile = {};
for (const item of dead) perFile[item.file] = (perFile[item.file] ?? 0) + 1;
if (write) {
  for (const { decl } of dead) { const rule = decl.parent; decl.remove(); if (rule.nodes.length === 0) { const parent = rule.parent; rule.remove(); if (parent.type === "atrule" && parent.nodes.length === 0) parent.remove(); } }
  for (const [file, root] of roots) fs.writeFileSync(path.join(dir, file), root.toString());
}
console.log(JSON.stringify({ sheets: order.length, deadDeclarations: dead.length, perFile, written: write }, null, 1));
if (process.argv.includes("--list")) for (const d of dead) console.log(`${d.file}:${d.decl.source.start.line}  ${d.decl.parent.selector.slice(0, 70)} { ${d.decl.prop} }  <- ${d.by}`);
