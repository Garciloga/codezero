/**
 * Orbit X F1 - read-only inventory; duplicate candidates are not proof of
 * computed CSS conflicts (media, specificity and DOM are not evaluated).
 * Usage: node scripts/orbit-x-style-audit.mjs --json
 */
import {existsSync, readFileSync} from "node:fs";
import {dirname, relative, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";

const properties = new Set([
  "color", "background", "background-color", "border", "border-color",
  "border-radius", "box-shadow", "font-family", "font-size",
  "line-height", "opacity", "text-shadow"
]);

export function scanDeclarations(content, filename) {
  const source = content.replace(/\/\*[\s\S]*?\*\//g, "");
  const result = [];
  for (const rule of source.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = rule[1].trim().replace(/\s+/g, " ");
    if (!selector || selector.startsWith("@") || /^(from|to|\d+%)$/.test(selector)) continue;
    const line = source.slice(0, rule.index).split("\n").length;
    for (const piece of rule[2].split(";")) {
      const colon = piece.indexOf(":");
      if (colon < 1) continue;
      const property = piece.slice(0, colon).trim().toLowerCase();
      const value = piece.slice(colon + 1).trim();
      if ((!properties.has(property) && !property.startsWith("--")) || !value) continue;
      result.push({filename, selector, property, value, line});
    }
  }
  return result;
}

export function analyzeSources(sources) {
  const all = sources.flatMap(({filename, content}) => scanDeclarations(content, filename));
  const groups = new Map();
  for (const declaration of all) {
    const key = declaration.selector + "\u0000" + declaration.property;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(declaration);
  }
  const hotspots = [];
  for (const group of groups.values()) {
    const files = [...new Set(group.map(item => item.filename))];
    const values = [...new Set(group.map(item => item.value))];
    if (files.length < 2 || values.length < 2) continue;
    hotspots.push({selector:group[0].selector,property:group[0].property,
      files,values:values.length,occurrences:group.length});
  }
  hotspots.sort((a,b)=>b.files.length-a.files.length||b.occurrences-a.occurrences||
    a.selector.localeCompare(b.selector)||a.property.localeCompare(b.property));
  return {cssFiles:sources.length, declarations:all.length,
    important:sources.reduce((n,item)=>n+(item.content.match(/!important\b/g)||[]).length,0),
    collisionCandidates:hotspots.length, hotspots:hotspots.slice(0,30)};
}

export function collectStyles(repoRoot) {
  const root = resolve(repoRoot);
  const queue = [resolve(root,"app/layout.tsx")];
  const seen = new Set(), sources = [];
  let directLayoutImports = 0, cssImports = 0;
  while (queue.length) {
    const path = queue.shift();
    if (seen.has(path)) continue;
    seen.add(path);
    if (!existsSync(path)) throw Error("Missing CSS or layout: "+relative(root,path));
    const content = readFileSync(path,"utf8");
    const isLayout = path.endsWith(".tsx");
    if (!isLayout) sources.push({filename:relative(root,path).replaceAll(sep,"/"),content});
    const regex = isLayout
      ? /import\s+["'](\.\/[^"']+\.css)["']\s*;?/g
      : /@import\s+["'](\.\/[^"']+\.css)["']\s*;?/g;
    for (const match of content.matchAll(regex)) {
      if (isLayout) directLayoutImports++;
      else cssImports++;
      const pathToAdd = resolve(dirname(path),match[1]);
      if (!pathToAdd.startsWith(root+sep)) throw Error("Import outside repository");
      queue.push(pathToAdd);
    }
  }
  return {sources,directLayoutImports,cssImports};
}

export function auditRepository(repoRoot) {
  const graph = collectStyles(repoRoot);
  return {...analyzeSources(graph.sources),directLayoutImports:graph.directLayoutImports,
    cssImports:graph.cssImports};
}

if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)),"..");
  const report = auditRepository(root);
  if (process.argv.includes("--json")) console.log(JSON.stringify(report,null,2));
  else console.log("Orbit X CSS: "+report.cssFiles+" files, "+
    report.directLayoutImports+" direct imports, "+report.cssImports+
    " nested imports, "+report.important+" !important, "+
    report.collisionCandidates+" duplicate candidates.");
}
