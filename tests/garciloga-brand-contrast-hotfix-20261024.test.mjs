import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const css=read("app/garciloga-animation-contrast-hotfix-20261024.css");
const brand=read("app/components/animated-brand.tsx");
const layout=read("app/layout.tsx");
const admin=read("app/inicio/platform-home.tsx");

function luminance(hex) {
  const channels=hex.match(/[0-9a-f]{2}/gi).map(ch=>{
    const v=parseInt(ch,16)/255; return v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4;
  });
  return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
}
function contrast(a,b) {
  const L1=luminance(a),L2=luminance(b);
  return (Math.max(L1,L2)+.05)/(Math.min(L1,L2)+.05);
}

test("brand animates after hydration, not invisibly before paint",()=>{
  assert.match(brand,/"use client"/);
  assert.match(brand,/setTimeout\(\(\)=>setStarted\(true\),360\)/);
  assert.match(brand,/data-g-motion=\{started\?"play":"idle"\}/);
  assert.match(brand,/compact\?<BrandMark\/>:<BrandLogo\/>/);
  const shell=read("app/components/vivo-shell.tsx");
  const header=read("app/components/public-header.tsx");
  for(const source of [shell,header])assert.match(source,/import AnimatedBrand from "\.\/animated-brand"/);
  assert.match(shell,/<AnimatedBrand\/>/);
  assert.doesNotMatch(shell,/<AnimatedBrand key=\{/);
  assert.match(header,/<AnimatedBrand key=\{/);
  assert.match(css,/\[data-g-motion="play"\]/);
  assert.match(css,/@keyframes g-visibility-enter/);
  assert.match(css,/@keyframes g-visibility-ribbon/);
  assert.match(css,/:hover \.g-brand-motion/);
  assert.match(css,/:focus-visible \.g-brand-motion/);
  assert.match(css,/:active \.g-brand-motion/);
  assert.match(css,/\.vivo-shell\[data-menu-density="compact"\] \.vivo-logo > \.g-brand-motion/);
  assert.match(css,/prefers-reduced-motion:reduce/);
});

test("admin dashboard screenshot labels and roadmap override legacy pale text",()=>{
  assert.match(admin,/className="inicio-hero platform-hero"/);
  assert.match(admin,/className="inicio-card board platform-roadmap"/);
  assert.match(admin,/style=\{\{color: 'var\(--i-board-muted\)'\}\}/);
  assert.match(css,/\.inicio-hero \.inicio-kpi :is\(\.inicio-kpi-label,\.inicio-kpi-note\)/);
  assert.match(css,/\.platform-roadmap \.inicio-stack small/);
  assert.match(css,/\.platform-roadmap \.inicio-card-head a/);
  assert.match(css,/color:var\(--g-readable-note\)!important/);
  assert.match(css,/color:var\(--g-readable-link\)!important/);
  assert.match(css,/opacity:1!important/);
});

test("chosen text colors meet WCAG AA for normal text on representative backgrounds",()=>{
  const pairs=[
    ["#284e42","#ffffff"],["#47645a","#ffffff"],["#006b50","#ffffff"],
    ["#d4e8dc","#102a25"],["#bfd6c9","#102a25"],["#99f2c5","#102a25"]
  ];
  for(const [fg,bg] of pairs)assert.ok(contrast(fg,bg)>=4.5,fg+" on "+bg+" contrast "+contrast(fg,bg).toFixed(2));
});
test("mobile shares CSS while legacy fallback and forced colors stay intact",()=>{
  assert.ok(layout.indexOf("garciloga-animation-contrast-hotfix-20261024.css")>
    layout.indexOf("garciloga-living-experience-20261024.css"));
  assert.match(css,/@media \(max-width:900px\)/);
  assert.match(css,/@media \(forced-colors:active\)/);
  assert.equal(css.split("{").length,css.split("}").length);
  assert.match(read("mobile/android/app/build.gradle.kts"),/codezero-nine\.vercel\.app/);
});
