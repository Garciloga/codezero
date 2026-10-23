import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {fileURLToPath} from "node:url";

const root = new URL("../", import.meta.url);
const read = path => readFileSync(fileURLToPath(new URL(path, root)), "utf8");

test("Mobile layout preferences are account-scoped and preserve old preferences", () => {
  const source = read("app/components/home-personalizer.tsx");
  assert.match(source, /dataset\.appearanceKey/);
  assert.match(read("app/layout.tsx"), /data-appearance-key/);
  assert.match(source, /garciloga\.home\.layout\.v1:/);
  assert.match(source, /mobileDensity:record\.mobileDensity==="comfortable"\?"comfortable":"compact"/);
  assert.match(source, /mobilePriority:record\.mobilePriority==="summary"\?"summary":"action"/);
  assert.match(source, /data-mobile-density=\{preferences\.mobileDensity\}/);
  assert.match(source, /data-mobile-priority=\{preferences\.mobilePriority\}/);
  for (const language of ["es","en","pt","fr"]) {
    assert.match(source, new RegExp("^  " + language + ":\\{", "m"));
  }
});

test("Compact mode is scoped to the authenticated home and preserves touch targets", () => {
  const css = read("app/adaptive-workspace-mobile-20261023.css");
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /\.gx-personalized-home\[data-mobile-density="compact"\]/);
  assert.match(css, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(css, /min-height: 44px/);
  assert.doesNotMatch(css, /\bzoom\s*:/);
  assert.doesNotMatch(css, /transform\s*:\s*scale/);
});

test("Adaptive CSS is imported after existing mobile regression fixes", () => {
  const layout = read("app/layout.tsx");
  const previous = layout.indexOf('import "./visual-regressions-20261022.css";');
  const adaptive = layout.indexOf('import "./adaptive-workspace-mobile-20261023.css";');
  assert.ok(previous >= 0 && adaptive > previous);
});

test("Mobile priority navigation preserves actual reading and focus order",()=>{
 const home=read("app/inicio/focus-home.tsx");
 const personalizer=read("app/components/home-personalizer.tsx");
 const css=read("app/adaptive-workspace-mobile-20261023.css");
 assert.match(home,/id="gx-home-overview" tabIndex=\{-1\} className="gx-kpis"/);
 assert.match(home,/id="mission-title" tabIndex=\{-1\}/);
 assert.match(home,/id="gx-home-overview" tabIndex=\{-1\}/);
 assert.match(personalizer,/className="gx-mobile-priority-shortcut"/);
 assert.match(personalizer,/#gx-home-overview/);
 assert.match(personalizer,/#mission-title/);
 assert.match(css,/\.gx-mobile-priority-shortcut:focus-visible/);
 assert.match(css,/scroll-margin-top:/);
 assert.doesNotMatch(css,/\.gx-home > \.gx-(?:kpis|home-layout)\s*\{\s*order/);
});
