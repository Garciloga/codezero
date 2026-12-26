/**
 * Orbit X F1: read-only CSS candidate inventory, not a computed-style engine.
 * Track @media/@supports/@container/@layer scopes to avoid cross-context noise.
 * Run: node scripts/orbit-x-style-audit.mjs --json
 */
import {existsSync, readFileSync} from "node:fs";
import {dirname, relative, resolve, sep} from "node:path";
import {fileURLToPath} from "node:url";

const properties = new Set([
  "color", "background", "background-color", "border", "border-color",
  "border-radius", "box-shadow", "font-family", "font-size",
  "line-height", "opacity", "text-shadow"
]);

function stripCommentsPreservingLines(text) {
  // CSS comment delimiters in strings are literal; preserve their contents,
  // plus every original line and character position for evidence.
  let output = "", quote = "", escaped = false, comment = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i + 1];
    if (comment) {
      if (ch === "*" && next === "/") {
        output += "  "; i++; comment = false;
      } else output += ch === "\n" || ch === "\r" ? ch : " ";
    } else if (quote) {
      output += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch; output += ch;
    } else if (ch === "/" && next === "*") {
      comment = true; output += "  "; i++;
    } else output += ch;
  }
  return output;
}

function currentScope(stack) {
  return stack.filter((frame) => frame.kind === "condition").map((frame) => frame.name).join(" | ");
}

function parseDeclaration(piece, frame, filename, line) {
  if (!frame || frame.kind !== "selector" || frame.keyframes) return null;
  const colon = piece.indexOf(":");
  if (colon <= 0) return null;
  const property = piece.slice(0, colon).trim().toLowerCase();
  const value = piece.slice(colon + 1).trim();
  if (!value || (!properties.has(property) && !property.startsWith("--"))) return null;
  return {
    filename, selector: frame.name, property, value,
    context: frame.context, nestingPath: frame.nestingPath, line,
    important: /!\s*important\s*$/i.test(value)
  };
}

export function scanDeclarations(content, filename) {
  const source = stripCommentsPreservingLines(content);
  const result = [];
  const stack = [];
  let buffer = "", line = 1, segmentLine = 1, quote = "", escape = false, parens = 0;
  // CSS strings and parentheses may contain punctuation that is not a rule delimiter.
  const flush = () => {
    if (buffer.trim()) {
      const declaration = parseDeclaration(buffer, stack.at(-1), filename, segmentLine);
      if (declaration) result.push(declaration);
    }
    buffer = "";
    segmentLine = line;
  };
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    if (quote) {
      buffer += ch;
      if (escape) escape = false;
      else if (ch === "\\") escape = true;
      else if (ch === quote) quote = "";
    } else if (ch === '"' || ch === "'") {
      quote = ch; buffer += ch;
    } else if (ch === "(" || ch === "[") {
      parens++; buffer += ch;
    } else if ((ch === ")" || ch === "]") && parens > 0) {
      parens--; buffer += ch;
    } else if (parens === 0 && ch === "{") {
      const name = buffer.trim().replace(/\s+/g, " ");
      const ancestor = stack.at(-1);
      const keyframes = Boolean(ancestor?.keyframes || /^@(?:-[a-z]+-)?keyframes\b/i.test(name));
      const isCondition = /^@(media|supports|container|layer|scope)\b/i.test(name);
      const nestingPath = stack.filter((frame) => frame.kind === "selector" && !frame.keyframes)
        .map((frame) => frame.name).join(" > ");
      stack.push({
        kind: isCondition ? "condition" : name.startsWith("@") ? "at-rule" : "selector",
        name, context: currentScope(stack), nestingPath, keyframes
      });
      buffer = ""; segmentLine = line;
    } else if (parens === 0 && ch === ";") {
      flush();
    } else if (parens === 0 && ch === "}") {
      flush();
      stack.pop();
    } else {
      buffer += ch;
    }
    if (ch === "\n") {
      line++;
      if (!buffer.trim()) segmentLine = line;
    }
  }
  return result;
}

/**
 * A selector list uses top-level commas only. Never split :is(), :where(),
 * :not(), attribute strings, or escaped commas in identifiers.
 */
export function splitSelectorList(selector) {
  const result = [];
  let buffer = "", parens = 0, brackets = 0, quote = "", escaped = false;
  for (const ch of selector) {
    if (escaped) { buffer += ch; escaped = false; continue; }
    if (ch === "\\") { buffer += ch; escaped = true; continue; }
    if (quote) {
      buffer += ch;
      if (ch === quote) quote = "";
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; buffer += ch; continue; }
    if (ch === "(") parens++;
    else if (ch === ")") parens = Math.max(0, parens - 1);
    else if (ch === "[") brackets++;
    else if (ch === "]") brackets = Math.max(0, brackets - 1);
    if (ch === "," && parens === 0 && brackets === 0) {
      if (buffer.trim()) result.push(buffer.trim());
      buffer = "";
    } else buffer += ch;
  }
  if (buffer.trim()) result.push(buffer.trim());
  return result;
}

export function analyzeSources(sources) {
  const all = sources.flatMap(({filename, content}) => scanDeclarations(content, filename));
  const groups = new Map();
  for (const item of all) {
    for (const selector of splitSelectorList(item.selector)) {
      const key = [item.context, item.nestingPath, selector, item.property].join("\u0000");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push({...item, selector});
    }
  }
  const hotspots = [], sameValueCandidates = [];
  // Auditors need the exact source location and declared value; file names
  // alone are insufficient to review cascade-sensitive legacy rules.
  // This is read-only evidence, NEVER an instruction to remove CSS.
  const sourceLocations=(group)=>group.slice(0,16).map(item=>({
    filename:item.filename,line:item.line,value:item.value,important:item.important
  }));
  for (const group of groups.values()) {
    const files = [...new Set(group.map((item) => item.filename))];
    const values = [...new Set(group.map((item) => item.value))];
    if (files.length < 2) continue;
    // Same-context, same-selector, same-property declarations across files
    // with exactly the same authored value and importance. This is ONLY a
    // candidate: @layer, source order, DOM, theme and indirect @import still
    // require visual review before deleting a declaration.
    if (values.length === 1 && new Set(group.map(item=>item.important)).size === 1) {
      sameValueCandidates.push({
        selector:group[0].selector,property:group[0].property,
        context:group[0].context,nestingPath:group[0].nestingPath,
        value:values[0],files,occurrences:group.length,
        important:group[0].important,
        locations:sourceLocations(group),locationsTruncated:group.length>16
      });
      continue;
    }
    if (values.length < 2) continue;
    hotspots.push({
      selector: group[0].selector, property: group[0].property,
      context: group[0].context, nestingPath: group[0].nestingPath,
      files, values: values.length,
      occurrences: group.length,
      important: group.some((item) => item.important),
      locations:sourceLocations(group),locationsTruncated:group.length>16
    });
  }
  hotspots.sort((a,b) => b.files.length - a.files.length ||
    b.occurrences - a.occurrences ||
    a.selector.localeCompare(b.selector) || a.property.localeCompare(b.property));
  sameValueCandidates.sort((a,b)=>b.files.length-a.files.length||
    b.occurrences-a.occurrences||a.selector.localeCompare(b.selector)||
    a.property.localeCompare(b.property));
  return {
    cssFiles: sources.length, declarations: all.length,
    important: all.filter((item) => item.important).length,
    collisionCandidates: hotspots.length, hotspots: hotspots.slice(0, 30),
    repeatedValueCandidates: sameValueCandidates.length,
    repeatedValueHotspots: sameValueCandidates.slice(0, 30)
  };
}


/**
 * Mask comments and template bodies in layout.tsx without shifting offsets
 * or destroying ordinary static import string literals. Not a TS parser.
 */
export function stripTsxImportsNoisePreservingLines(text) {
  let output = "", state = "code", escaped = false;
  const blank = ch => ch === "\n" || ch === "\r" ? ch : " ";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i], next = text[i+1];
    if (state === "line-comment") {
      if (ch === "\n" || ch === "\r") {
        state = "code"; output += ch;
      } else output += " ";
      continue;
    }
    if (state === "block-comment") {
      if (ch === "*" && next === "/") {
        output += "  "; i++; state = "code";
      } else output += blank(ch);
      continue;
    }
    if (state === "template") {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch.charCodeAt(0) === 96) state = "code";
      output += blank(ch);
      continue;
    }
    if (state === "single" || state === "double") {
      output += ch;
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if ((state === "single" && ch === "'") ||
               (state === "double" && ch === '"')) state = "code";
      continue;
    }
    if (ch === "/" && next === "/") {
      output += "  "; i++; state = "line-comment";
    } else if (ch === "/" && next === "*") {
      output += "  "; i++; state = "block-comment";
    } else if (ch.charCodeAt(0) === 96) {
      output += " "; state = "template";
    } else if (ch === "'") {
      output += ch; state = "single";
    } else if (ch === '"') {
      output += ch; state = "double";
    } else output += ch;
  }
  return output;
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
    if (!existsSync(path)) throw Error("Missing CSS or layout: " + relative(root,path));
    const content = readFileSync(path,"utf8");
    const isLayout = path.endsWith(".tsx");
    if (!isLayout) sources.push({filename:relative(root,path).replaceAll(sep,"/"),content});
    const regex = isLayout
      ? /^[\t ]*import[\t ]+["'](\.\/[^"']+\.css)["'][\t ]*;?/gm
      : /^[\t ]*@import[\t ]+["'](\.\/[^"']+\.css)["'][\t ]*;/gm;
    // Layout imports inside TSX block comments must not enter the CSS graph.
    // Anchoring the rule also ignores line comments and inline string literals.
    const importSource = isLayout ? stripTsxImportsNoisePreservingLines(content)
      : stripCommentsPreservingLines(content);
    for (const match of importSource.matchAll(regex)) {
      if (isLayout) directLayoutImports++;
      else cssImports++;
      const target = resolve(dirname(path),match[1]);
      if (!target.startsWith(root+sep)) throw Error("Import outside repository");
      queue.push(target);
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
    report.directLayoutImports+" layout imports, "+report.cssImports+
    " nested imports, "+report.important+" !important declarations, "+
    report.collisionCandidates+" conflicting values, "+report.repeatedValueCandidates+
    " identical declaration candidates.");
}
